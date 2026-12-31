/**
 * Alokasi multi-strategi (portfolio construction) di atas deret return out-of-sample strategi yang sudah ada.
 *
 * Aturan keras:
 *  - Bobot pada bar t hanya memakai return bar < t (causal), dihitung ulang tiap `rebalance` bar.
 *  - Biaya = costBps × Σ|Δbobot| saat rebalance (dan |Δskala| untuk overlay target volatilitas).
 *  - Metode utama dideklarasikan SEBELUM melihat hasil (ERC). Metode lain hanya pembanding, tidak dipilih berdasarkan hasil.
 *  - "Lebih baik dari bobot sama" hanya dinyatakan bila CI95 bootstrap-blok selisih Sharpe berpasangan > 0.
 */
import { evaluate, type Metrics } from "./backtest";
import { corr, mean, rng, solve, std } from "./math";

export type AllocMethod = "equal" | "invvol" | "erc" | "minvar";
export const PRIMARY: AllocMethod = "erc";
export const METHOD_LABEL: Record<AllocMethod, string> = {
  equal: "Bobot sama (1/N)",
  invvol: "Kebalikan volatilitas",
  erc: "Risk parity (ERC)",
  minvar: "Varians minimum (long-only)",
};

export interface PortfolioInput {
  names: string[];
  /** cap waktu (ms) tiap bar, sudah selaras antar strategi */
  t: number[];
  /** r[i][k] = return strategi i pada bar k (OOS, setelah biaya masing-masing) */
  r: number[][];
}
export interface AllocOpts {
  lookback: number;
  rebalance: number;
  costBps: number;
  ppy: number;
  /** target volatilitas tahunan overlay; undefined = tanpa overlay */
  targetVol?: number;
  maxLev?: number;
}

/** Matriks kovarians sampel dengan shrinkage ke diagonal (intensitas tetap δ, dicatat di dokumentasi). */
export function shrunkCov(win: number[][], delta = 0.2): number[][] {
  const n = win.length;
  const m = win.map((x) => mean(x));
  const T = win[0].length;
  const C = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++)
    for (let j = i; j < n; j++) {
      let s = 0;
      for (let k = 0; k < T; k++) s += (win[i][k] - m[i]) * (win[j][k] - m[j]);
      const c = s / Math.max(1, T - 1);
      C[i][j] = C[j][i] = i === j ? c : c * (1 - delta);
    }
  return C;
}

const normalize = (w: number[]) => {
  const s = w.reduce((a, b) => a + b, 0);
  return s > 0 ? w.map((x) => x / s) : w.map(() => 1 / w.length);
};

export function ercWeights(C: number[][]): number[] {
  const n = C.length;
  let w = normalize(C.map((_, i) => 1 / Math.sqrt(Math.max(C[i][i], 1e-18))));
  for (let it = 0; it < 500; it++) {
    const m = C.map((row) => row.reduce((s, v, j) => s + v * w[j], 0));
    const rc = w.map((x, i) => x * m[i]);
    const avg = rc.reduce((a, b) => a + b, 0) / n;
    const next = normalize(w.map((x, i) => (rc[i] > 0 ? x * Math.sqrt(avg / rc[i]) : x)));
    const d = next.reduce((s, x, i) => s + Math.abs(x - w[i]), 0);
    w = next;
    if (d < 1e-10) break;
  }
  return w;
}

export function minVarWeights(C: number[][]): number[] {
  let active = C.map((_, i) => i);
  for (let guard = 0; guard < C.length; guard++) {
    const sub = active.map((i) => active.map((j) => C[i][j]));
    let x: number[];
    try {
      x = solve(sub, new Array(active.length).fill(1));
    } catch {
      return normalize(C.map((_, i) => 1 / Math.max(C[i][i], 1e-18)));
    }
    const s = x.reduce((a, b) => a + b, 0);
    const w = x.map((v) => v / s);
    const neg = w.findIndex((v) => v < 0);
    if (neg < 0) {
      const out = new Array(C.length).fill(0);
      active.forEach((i, k) => (out[i] = w[k]));
      return out;
    }
    // buang aset dengan bobot paling negatif lalu selesaikan ulang
    let worst = 0;
    w.forEach((v, k) => v < w[worst] && (worst = k));
    active = active.filter((_, k) => k !== worst);
    if (active.length === 1) {
      const out = new Array(C.length).fill(0);
      out[active[0]] = 1;
      return out;
    }
  }
  return normalize(C.map(() => 1));
}

export function weightsFor(method: AllocMethod, win: number[][]): number[] {
  const n = win.length;
  if (method === "equal") return new Array(n).fill(1 / n);
  const C = shrunkCov(win);
  if (method === "invvol") return normalize(C.map((_, i) => 1 / Math.sqrt(Math.max(C[i][i], 1e-18))));
  if (method === "erc") return ercWeights(C);
  return minVarWeights(C);
}

export interface AllocRun {
  method: AllocMethod;
  /** deret return portofolio (indeks sama dengan input; bar warm-up bernilai 0 dan dibuang oleh `from`) */
  r: number[];
  from: number;
  avgWeights: number[];
  turnoverPerYear: number;
  costDragPerYear: number;
}

export function runAllocation(inp: PortfolioInput, method: AllocMethod, o: AllocOpts): AllocRun {
  const n = inp.r.length;
  const T = inp.r[0].length;
  const out = new Array(T).fill(0);
  let w = new Array(n).fill(1 / n);
  const wSum = new Array(n).fill(0);
  let nW = 0;
  let turn = 0;
  let cost = 0;
  let scale = 1;
  let pv: number[] = [];
  for (let k = o.lookback; k < T; k++) {
    if ((k - o.lookback) % o.rebalance === 0) {
      const win = inp.r.map((x) => x.slice(k - o.lookback, k));
      const nw = weightsFor(method, win);
      const d = nw.reduce((s, x, i) => s + Math.abs(x - w[i]), 0);
      const c = k === o.lookback ? 0 : (o.costBps / 1e4) * d;
      turn += k === o.lookback ? 0 : d;
      cost += c;
      out[k] -= c;
      w = nw;
    }
    let rp = 0;
    for (let i = 0; i < n; i++) rp += w[i] * inp.r[i][k];
    if (o.targetVol) {
      // skala dari volatilitas realisasi 30 bar terakhir (causal: hanya bar < k)
      const seg = pv.slice(-30);
      let ns = scale;
      if (seg.length >= 20) {
        const sd = std(seg) * Math.sqrt(o.ppy);
        ns = sd > 0 ? Math.min(o.maxLev ?? 2, o.targetVol / sd) : scale;
      }
      const c = (o.costBps / 1e4) * Math.abs(ns - scale);
      cost += c;
      out[k] -= c;
      scale = ns;
      out[k] += rp * scale;
      pv.push(rp);
    } else {
      out[k] += rp;
      pv.push(rp);
    }
    w.forEach((x, i) => (wSum[i] += x));
    nW++;
  }
  const years = Math.max(1e-9, (T - o.lookback) / o.ppy);
  return { method, r: out, from: o.lookback, avgWeights: wSum.map((x) => x / Math.max(1, nW)), turnoverPerYear: turn / years, costDragPerYear: cost / years };
}

/** Bootstrap blok sirkular berpasangan untuk selisih Sharpe tahunan (a − b). */
export function pairedSharpeDiff(a: number[], b: number[], ppy: number, sims = 1000, seed = 777): { diff: number; ci: [number, number]; pBetter: number } {
  const n = Math.min(a.length, b.length);
  const sr = (x: number[]) => {
    const s = std(x);
    return s > 0 ? (mean(x) / s) * Math.sqrt(ppy) : 0;
  };
  const diff = sr(a.slice(0, n)) - sr(b.slice(0, n));
  const L = Math.max(2, Math.round(2 * Math.cbrt(n)));
  const R = rng(seed);
  const ds: number[] = [];
  for (let s = 0; s < sims; s++) {
    const xa: number[] = [];
    const xb: number[] = [];
    while (xa.length < n) {
      const st = Math.floor(R.uni() * n);
      for (let j = 0; j < L && xa.length < n; j++) {
        xa.push(a[(st + j) % n]);
        xb.push(b[(st + j) % n]);
      }
    }
    ds.push(sr(xa) - sr(xb));
  }
  ds.sort((x, y) => x - y);
  const q = (p: number) => ds[Math.min(ds.length - 1, Math.max(0, Math.floor(p * ds.length)))];
  return { diff, ci: [q(0.025), q(0.975)], pBetter: ds.filter((d) => d > 0).length / ds.length };
}

export interface PortfolioReport {
  names: string[];
  span: { from: number; to: number; bars: number };
  opts: AllocOpts;
  components: { name: string; metrics: Metrics }[];
  correlation: number[][];
  diversificationRatio: number;
  methods: { method: AllocMethod; label: string; metrics: Metrics; avgWeights: number[]; turnoverPerYear: number; costDragPerYear: number; vsEqual: { diff: number; ci: [number, number]; pBetter: number } | null }[];
  volTargeted: { metrics: Metrics; avgScaleNote: string } | null;
  dropOne: { name: string; sharpe: number; dSharpe: number }[];
  verdict: { level: "terbukti" | "belum-terbukti" | "tidak-ada-edge" | "data-kurang"; reasons: string[] };
}

export function portfolioReport(inp: PortfolioInput, over: Partial<AllocOpts> = {}): PortfolioReport {
  const n = inp.r.length;
  const T = inp.r[0]?.length ?? 0;
  const o: AllocOpts = { lookback: 90, rebalance: 30, costBps: 5, ppy: 365, targetVol: undefined, maxLev: 2, ...over };
  const empty = (reason: string): PortfolioReport => ({
    names: inp.names,
    span: { from: inp.t[0] ?? 0, to: inp.t[T - 1] ?? 0, bars: T },
    opts: o,
    components: [],
    correlation: [],
    diversificationRatio: 1,
    methods: [],
    volTargeted: null,
    dropOne: [],
    verdict: { level: "data-kurang", reasons: [reason] },
  });
  if (n < 2) return empty("Butuh minimal 2 strategi dengan deret OOS yang beririsan.");
  if (T < o.lookback + 180) return empty(`Irisan OOS hanya ${T} bar; butuh minimal ${o.lookback + 180}.`);
  const sl = (x: number[]) => [0, ...x.slice(o.lookback + 1)];
  const comps = inp.r.map((x, i) => ({ name: inp.names[i], metrics: evaluate(sl(x), o.ppy) }));
  const corrM = inp.r.map((a) => inp.r.map((b) => corr(a.slice(o.lookback), b.slice(o.lookback))));
  const runs = (["equal", "invvol", "erc", "minvar"] as AllocMethod[]).map((m) => runAllocation(inp, m, o));
  const eq = runs[0];
  const seg = (r: number[]) => r.slice(o.lookback + 1);
  const methods = runs.map((run) => ({
    method: run.method,
    label: METHOD_LABEL[run.method],
    metrics: evaluate([0, ...seg(run.r)], o.ppy),
    avgWeights: run.avgWeights,
    turnoverPerYear: run.turnoverPerYear,
    costDragPerYear: run.costDragPerYear,
    vsEqual: run.method === "equal" ? null : pairedSharpeDiff(seg(run.r), seg(eq.r), o.ppy),
  }));
  const eqW = new Array(n).fill(1 / n);
  const sig = inp.r.map((x) => std(x.slice(o.lookback)));
  const portSd = std(inp.r[0].slice(o.lookback).map((_, k) => inp.r.reduce((s, x, i) => s + eqW[i] * x[o.lookback + k], 0)));
  const divRatio = portSd > 0 ? sig.reduce((s, v, i) => s + eqW[i] * v, 0) / portSd : 1;
  const vt = runAllocation(inp, PRIMARY, { ...o, targetVol: over.targetVol ?? 0.15 });
  const dropOne = inp.names.map((name, i) => {
    const sub: PortfolioInput = { names: inp.names.filter((_, j) => j !== i), t: inp.t, r: inp.r.filter((_, j) => j !== i) };
    if (sub.r.length < 1) return { name, sharpe: 0, dSharpe: 0 };
    const run = sub.r.length === 1 ? { r: sub.r[0] } : runAllocation(sub, "equal", o);
    const m = evaluate(sub.r.length === 1 ? sl(run.r) : [0, ...seg(run.r)], o.ppy);
    return { name, sharpe: m.sharpe, dSharpe: m.sharpe - methods[0].metrics.sharpe };
  });

  const primary = methods.find((m) => m.method === PRIMARY)!;
  const reasons: string[] = [];
  const eqM = methods[0].metrics;
  reasons.push(`Bobot sama: Sharpe ${eqM.sharpe.toFixed(2)} (CI95 ${eqM.sharpeCI[0].toFixed(2)} … ${eqM.sharpeCI[1].toFixed(2)}), maks. drawdown ${(eqM.maxDrawdown * 100).toFixed(1)}%.`);
  let level: PortfolioReport["verdict"]["level"] = "belum-terbukti";
  if (eqM.sharpe <= 0 || eqM.sharpeCI[1] <= 0) {
    level = "tidak-ada-edge";
    reasons.push("Gabungan strategi tidak menghasilkan Sharpe positif pada data OOS: menggabungkan tidak menciptakan edge bila komponennya tidak punya edge.");
  } else if (eqM.sharpeCI[0] > 0) {
    level = "terbukti";
    reasons.push("Batas bawah CI95 Sharpe portofolio gabungan > 0: ada bukti statistik edge pada gabungan (bukan jaminan ke depan).");
  } else reasons.push("Sharpe positif tetapi CI95 mencakup 0: belum cukup bukti.");
  const v = primary.vsEqual;
  if (v) reasons.push(`ERC vs bobot sama: selisih Sharpe ${v.diff >= 0 ? "+" : ""}${v.diff.toFixed(2)} (CI95 ${v.ci[0].toFixed(2)} … ${v.ci[1].toFixed(2)}); ${v.ci[0] > 0 ? "ERC terbukti lebih baik." : v.ci[1] < 0 ? "ERC terbukti lebih buruk." : "perbedaan tidak signifikan, pilih yang paling sederhana."}`);
  const avgCorr = (() => {
    let s = 0;
    let c = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) (s += corrM[i][j]), c++;
    return c ? s / c : 0;
  })();
  reasons.push(`Korelasi rata-rata antar strategi ${avgCorr.toFixed(2)}; rasio diversifikasi ${divRatio.toFixed(2)}.`);
  return {
    names: inp.names,
    span: { from: inp.t[o.lookback] ?? 0, to: inp.t[T - 1] ?? 0, bars: T - o.lookback },
    opts: o,
    components: comps,
    correlation: corrM,
    diversificationRatio: divRatio,
    methods,
    volTargeted: { metrics: evaluate([0, ...seg(vt.r)], o.ppy), avgScaleNote: `Target volatilitas ${((over.targetVol ?? 0.15) * 100).toFixed(0)}% tahunan, leverage maks ${(o.maxLev ?? 2).toFixed(1)}×, pada bobot ERC.` },
    dropOne,
    verdict: { level, reasons },
  };
}

/** Irisan waktu beberapa strategi: hanya bar yang ada di SEMUA deret. */
export function alignStreams(streams: { name: string; t: number[]; r: number[] }[]): PortfolioInput {
  const maps = streams.map((s) => new Map(s.t.map((x, i) => [x, s.r[i]])));
  const common = streams[0].t.filter((x) => maps.every((m) => m.has(x))).sort((a, b) => a - b);
  return { names: streams.map((s) => s.name), t: common, r: maps.map((m) => common.map((x) => m.get(x) as number)) };
}
