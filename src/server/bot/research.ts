/**
 * Riset keunggulan (edge). Murni, tanpa I/O. Memakai mesin uji yang sudah ada (backtest, walk-forward, PBO, DSR).
 * Daftar strategi, parameter, dan syarat lulus ditetapkan SEBELUM melihat hasil. Tidak ada yang dipromosikan otomatis.
 */
import { buildLeg, deflatedSharpe, maxDrawdown, runPortfolio, walkForward, type Candidate, type Leg } from "@/server/quant/backtest";
import { kurtosis, mean, skewness, std } from "@/server/quant/math";
import { pbo } from "@/server/quant/pbo";
import { DEFAULT_CONFIG, type Config } from "./config";
import { replay } from "./report";
import type { Bar } from "./strategy";

const DAY = 86_400_000;
export const COST = { feeBps: DEFAULT_CONFIG.feeRate * 1e4, slipBps: DEFAULT_CONFIG.slippage * 1e4 };
const DOUBLE = { feeBps: COST.feeBps * 2, slipBps: COST.slipBps * 2 };
const STOP_ATR = 2.5;
export const NEED_RESEARCH = { dsr: 0.95, pbo: 0.5, neighbours: 0.6, trades: 30, years: 3, gaps: 0.01 };
export const WF = { train: 365, test: 91, purge: 5 };

export interface Check { id: string; label: string; ok: boolean }
export interface Stats { ret: number; sharpe: number; maxDd: number; recent: number; days: number }
export interface Row {
  tf: string; family: string; hypothesis: string; fails: string; candidates: number; trades: number;
  oos: Stats; cost1x: number; delayed: number; neighbours: number; pbo: number | null; dsr: number | null;
  checks: Check[]; passed: boolean; note?: string;
}
export interface EngineVerdict {
  tf: string; base: Stats; walk: number; delayed: number; roundTrips: number; neighbours: number; pbo: number | null; dsr: number | null;
  /** rata-rata dan simpangan return harian (biaya dobel) untuk menilai apakah latihan sejalan dengan uji */
  mean: number; sd: number; checks: Check[]; passed: boolean;
}
export interface Experiment { tf: string; family: string; id: string; params: unknown; sharpe: number; ret: number; maxDd: number }
export interface Bench { tf: string; from: number; to: number; btc: Stats; eth: Stats | null; half: Stats | null; cash: Stats; combined: Stats | null }

export const compound = (r: number[]) => r.reduce((a, x) => a * (1 + x), 1) - 1;
export function stats(r: number[]): Stats {
  const sd = r.length > 1 ? std(r) : 0, eq = [1];
  for (const x of r) eq.push(eq[eq.length - 1] * (1 + x));
  return { ret: eq[eq.length - 1] - 1, sharpe: sd > 0 ? (mean(r) / sd) * Math.sqrt(365) : 0, maxDd: maxDrawdown(eq), recent: compound(r.slice(-730)), days: r.length };
}
/** Return per lilin digabung menjadi return per hari (UTC). */
export function daily(t: number[], r: number[]): { t: number[]; r: number[] } {
  const out = { t: [] as number[], r: [] as number[] };
  let cur = NaN, eq = 1;
  for (let i = 0; i < r.length; i++) {
    const d = Math.floor(t[i] / DAY) * DAY;
    if (d !== cur) { if (!Number.isNaN(cur)) { out.t.push(cur); out.r.push(eq - 1); } cur = d; eq = 1; }
    eq *= 1 + r[i];
  }
  if (!Number.isNaN(cur)) { out.t.push(cur); out.r.push(eq - 1); }
  return out;
}
/** Porsi lilin yang hilang dari data. */
export function gapRatio(bars: Bar[], ms: number): number {
  if (bars.length < 2) return 1;
  const expected = (bars[bars.length - 1].t - bars[0].t) / ms + 1;
  return Math.max(0, 1 - bars.length / expected);
}

/* ---------- alat sinyal (semua hanya memakai data sampai lilin i) ---------- */
const prefix = (x: number[]) => { const p = [0]; for (const v of x) p.push(p[p.length - 1] + v); return p; };
const avg = (p: number[], i: number, w: number) => (i + 1 >= w ? (p[i + 1] - p[i + 1 - w]) / w : NaN);
/** Nilai tertinggi (dir=1) atau terendah (dir=-1) dari w lilin SEBELUM lilin i. */
export function prevExtreme(x: number[], w: number, dir: 1 | -1): number[] {
  const out = new Array(x.length).fill(NaN), q: number[] = [];
  let head = 0;
  for (let i = 0; i < x.length; i++) {
    if (i >= w) { while (q[head] < i - w) head++; out[i] = x[q[head]]; }
    while (q.length > head && dir * x[q[q.length - 1]] <= dir * x[i]) q.pop();
    q.push(i);
  }
  return out;
}

/** Ubah aturan masuk/keluar menjadi target bobot: risiko 1% pada stop 2,5×ATR, maksimal 25% per koin. */
export function positions(bars: Bar[], enter: (i: number) => boolean, exit: (i: number) => boolean): number[] {
  const tr = bars.map((b, i) => (i ? Math.max(b.h - b.l, Math.abs(b.h - bars[i - 1].c), Math.abs(b.l - bars[i - 1].c)) : b.h - b.l));
  const p = prefix(tr), out = new Array(bars.length).fill(0);
  let w = 0, stop = 0, armed = true;
  for (let i = 14; i < bars.length; i++) {
    const c = bars[i].c;
    if (w > 0) {
      if (c < stop) { w = 0; armed = false; }
      else if (exit(i)) w = 0;
    } else {
      const go = enter(i);
      if (!go) armed = true;
      else if (armed) {
        const dist = STOP_ATR * avg(p, i, 14);
        if (dist > 0 && dist < c) { w = Math.min(DEFAULT_CONFIG.maxPosition, (DEFAULT_CONFIG.riskPerTrade * c) / dist); stop = c - dist; }
      }
    }
    out[i] = w;
  }
  return out;
}

export interface Pair { t: number[]; btc: Bar[]; eth: Bar[] }
/** Samakan waktu BTC dan ETH. */
export function align(btc: Bar[], eth: Bar[]): Pair {
  const e = new Map(eth.map((b) => [b.t, b]));
  const a = btc.filter((b) => e.has(b.t));
  return { t: a.map((b) => b.t), btc: a, eth: a.map((b) => e.get(b.t)!) };
}

interface Variant { id: string; params: Record<string, number>; targets: (pair: Pair, perDay: number) => (number[] | null)[] }
export interface Family { name: string; hypothesis: string; fails: string; variants: Variant[] }
const both = (pair: Pair, f: (bars: Bar[]) => number[]) => [f(pair.btc), f(pair.eth)];

function momentum(bars: Bar[], looks: number[], need: number, gate?: boolean[]): number[] {
  const c = bars.map((b) => b.c), max = Math.max(...looks);
  const votes = (i: number) => (i < max ? 0 : looks.filter((L) => c[i] > c[i - L]).length);
  return positions(bars, (i) => (!gate || gate[i]) && votes(i) >= need, (i) => votes(i) < need || (!!gate && !gate[i]));
}
const above = (bars: Bar[], w: number) => { const c = bars.map((b) => b.c), p = prefix(c); return c.map((x, i) => x > avg(p, i, w)); };
const grid = <A, B>(a: A[], b: B[]) => a.flatMap((x) => b.map((y) => [x, y] as const));
const bars_ = (days: number, perDay: number) => Math.max(2, Math.round(days * perDay));

export const FAMILIES: Family[] = [
  {
    name: "Momentum multi-horizon", hypothesis: "Koin yang naik pada rentang minggu sampai bulan cenderung lanjut naik.",
    fails: "Pasar bolak-balik tanpa arah; pembalikan tajam.",
    variants: grid([0.5, 1, 2], [2, 3]).map(([s, need]) => ({ id: `x${s}/${need}`, params: { skala: s, setuju: need }, targets: (p, d) => both(p, (b) => momentum(b, [7, 21, 84].map((x) => bars_(x * s, d)), need)) })),
  },
  {
    name: "Momentum dengan filter rezim", hypothesis: "Momentum hanya bekerja saat BTC berada di atas rata-rata jangka panjangnya.",
    fails: "BTC melintasi rata-rata berulang kali.",
    variants: [50, 100, 150, 200].map((days) => ({ id: `sma${days}`, params: { hariRezim: days }, targets: (p, d) => { const g = above(p.btc, bars_(days, d)); return both(p, (b) => momentum(b, [7, 21, 84].map((x) => bars_(x, d)), 2, g)); } })),
  },
  {
    name: "Breakout volatilitas", hypothesis: "Menembus harga tertinggi beberapa hari terakhir memulai pergerakan besar.",
    fails: "Tembusan palsu di pasar sempit.",
    variants: [5, 10, 20, 40].map((days) => ({ id: `n${days}`, params: { hari: days }, targets: (p, d) => both(p, (b) => {
      const c = b.map((x) => x.c), hi = prevExtreme(b.map((x) => x.h), bars_(days, d), 1), lo = prevExtreme(b.map((x) => x.l), bars_(days / 2, d), -1);
      return positions(b, (i) => c[i] > hi[i], (i) => c[i] < lo[i]);
    }) })),
  },
  {
    name: "Balik ke rata-rata", hypothesis: "Jatuh tajam sesaat di dalam tren naik cenderung pulih.",
    fails: "Jatuh berlanjut menjadi tren turun; biaya lebih besar daripada pantulan.",
    variants: grid([24, 48, 96, 192], [2, 2.5]).map(([w, k]) => ({ id: `w${w}/k${k}`, params: { lilin: w, simpangan: k }, targets: (p, d) => both(p, (b) => {
      const c = b.map((x) => x.c), s = prefix(c), q = prefix(c.map((x) => x * x)), trend = above(b, bars_(100, d));
      const z = c.map((x, i) => { const m = avg(s, i, w), v = avg(q, i, w) - m * m; return v > 0 ? (x - m) / Math.sqrt(v) : 0; });
      return positions(b, (i) => trend[i] && z[i] < -k, (i) => z[i] >= 0);
    }) })),
  },
  {
    name: "Aliran beli agresif", hypothesis: "Bila pembeli agresif mendominasi volume, harga cenderung lanjut naik.",
    fails: "Aliran order sudah tercermin di harga; biaya menghapus sisa keunggulan.",
    variants: grid([6, 24, 96, 384], [0.01, 0.02]).map(([w, thr]) => ({ id: `w${w}/${thr}`, params: { lilin: w, ambang: thr }, targets: (p) => both(p, (b) => {
      const tb = prefix(b.map((x) => x.tb)), v = prefix(b.map((x) => x.v));
      const imb = b.map((_, i) => { const vol = avg(v, i, w); return vol > 0 ? avg(tb, i, w) / vol - 0.5 : 0; });
      return positions(b, (i) => imb[i] > thr, (i) => imb[i] < 0);
    }) })),
  },
  {
    name: "BTC memimpin ETH", hypothesis: "Lonjakan BTC diikuti ETH dengan jeda.",
    fails: "Keduanya bergerak bersamaan sehingga tidak ada jeda yang bisa dipakai.",
    variants: grid([1, 4, 12], [1, 2]).map(([k, z]) => ({ id: `k${k}/z${z}`, params: { lilin: k, simpangan: z }, targets: (p) => {
      const c = p.btc.map((x) => x.c), r = c.map((x, i) => (i ? Math.log(x / c[i - 1]) : 0)), s = prefix(r), q = prefix(r.map((x) => x * x)), W = 200;
      const jump = c.map((x, i) => { if (i < W + k) return false; const m = avg(s, i - k, W), v = avg(q, i - k, W) - m * m; return v > 0 && Math.log(x / c[i - k]) > z * Math.sqrt(v * k); });
      let last = -1e9;
      return [null, positions(p.eth, (i) => { if (jump[i]) last = i; return jump[i]; }, (i) => { if (jump[i]) last = i; return i - last >= k; })];
    } })),
  },
];

export const NOT_TESTED = [
  ["Funding dan basis carry", "butuh posisi jual di kontrak berjangka; bot ini hanya spot"],
  ["Lead-lag open interest", "bursa hanya menyediakan riwayat open interest sekitar 30 hari"],
  ["Premium harga bursa Indonesia dan peristiwa", "tidak ada riwayat yang bisa dipercaya"],
] as const;

/* ---------- penilaian ---------- */
export interface Pending_ { tf: string; family: string; hypothesis: string; fails: string; candidates: number; trades: number; days: number[]; r: number[]; cost1x: number; delayed: number; neighbours: number; pbo: number | null; note?: string }

/** Walk-forward atas beberapa kandidat yang return per barnya sudah dihitung. */
function choose(t: number[], cands: Candidate[], perDay: number) {
  const opts = { minTrain: Math.round(WF.train * perDay), test: Math.round(WF.test * perDay), purge: Math.round(WF.purge * perDay) };
  return walkForward(cands, t.length, opts);
}

/** Susun satu keluarga strategi dari daftar kandidat (return 1x, 2x, dan 2x dengan order terlambat satu lilin). */
export function assemble(
  meta: { tf: string; family: string; hypothesis: string; fails: string; note?: string }, t: number[], perDay: number,
  cands: { id: string; params: Record<string, number>; r1: number[]; r2: number[]; late: number[]; entries: number[] }[],
  log: (e: Experiment) => void, sr: number[],
): Pending_ | null {
  const wf = choose(t, cands.map((c) => ({ id: c.id, params: c.params, r: c.r2 })), perDay);
  if (!wf.folds.length) return null;
  const pick = (key: "r1" | "r2" | "late") => wf.folds.flatMap((f) => cands.find((c) => c.id === f.chosen)![key].slice(f.testStart, f.testEnd));
  const times = wf.oosIdx.map((i) => t[i]);
  const full = cands.map((c) => daily(t, c.r2));
  const from = wf.folds[0].testStart;
  cands.forEach((c, i) => {
    const s = stats(full[i].r);
    sr.push(s.sharpe / Math.sqrt(365));
    log({ tf: meta.tf, family: meta.family, id: c.id, params: c.params, sharpe: s.sharpe, ret: s.ret, maxDd: s.maxDd });
  });
  const oos = daily(times, pick("r2"));
  return {
    ...meta, candidates: cands.length, days: oos.t, r: oos.r,
    trades: wf.folds.reduce((a, f) => a + cands.find((c) => c.id === f.chosen)!.entries.filter((i) => i >= f.testStart && i < f.testEnd).length, 0),
    cost1x: compound(pick("r1")), delayed: compound(pick("late")),
    neighbours: cands.filter((c) => compound(c.r2.slice(from)) > 0).length / cands.length,
    pbo: pbo(full.map((d) => d.r))?.pbo ?? null,
  };
}

/** Satu keluarga strategi pada satu kecepatan, portofolio BTC+ETH. */
export function testFamily(f: Family, tf: string, pair: Pair, perDay: number, log: (e: Experiment) => void, sr: number[]): Pending_ | null {
  const px = [pair.btc, pair.eth].map((b) => ({ o: b.map((x) => x.o), h: b.map((x) => x.h), l: b.map((x) => x.l), c: b.map((x) => x.c) }));
  const cands = f.variants.map((v) => {
    const targets = v.targets(pair, perDay);
    const legs = (lag: number) => targets.flatMap((tg, k): Leg[] => (tg ? [buildLeg(px[k], lag ? [...new Array(lag).fill(0), ...tg.slice(0, -lag)] : tg, null)] : []));
    const now = legs(0);
    const entries = targets.flatMap((tg) => (tg ? tg.flatMap((w, i) => (w > 0 && !(tg[i - 1] > 0) ? [i] : [])) : []));
    return { id: v.id, params: v.params, r1: runPortfolio(now, COST).r, r2: runPortfolio(now, DOUBLE).r, late: runPortfolio(legs(1), DOUBLE).r, entries };
  });
  return assemble({ tf, family: f.name, hypothesis: f.hypothesis, fails: f.fails }, pair.t, perDay, cands, log, sr);
}

/**
 * Rotasi antar koin (harian) dengan daftar koin menurut waktunya: tiap minggu dipilih dari koin yang saat itu paling ramai,
 * termasuk yang kemudian dihapus bursa.
 */
export function testRotation(data: Record<string, Bar[]>, log: (e: Experiment) => void, sr: number[]): Pending_ | null {
  const btc = data.BTC, t = btc.map((b) => b.t), T = t.length, at = new Map(t.map((x, i) => [x, i]));
  const coins = Object.keys(data).map((coin) => {
    const o = new Array(T).fill(NaN), c = new Array(T).fill(NaN), v = new Array(T).fill(0);
    let last = -1;
    for (const b of data[coin]) { const i = at.get(b.t); if (i === undefined) continue; o[i] = b.o; c[i] = b.c; v[i] = b.v; last = i; }
    return { coin, o, c, last, vol: prefix(v), age: prefix(c.map((x) => (Number.isFinite(x) ? 1 : 0))) };
  });
  const gone = coins.filter((k) => k.last >= 0 && k.last < T - 30).length;
  const trend = above(btc, 100);
  const cands = grid([14, 30, 90], [3, 5]).map(([look, top]) => {
    const targets = new Map<string, number[]>(), entries: number[] = [];
    let held: string[] = [];
    for (let i = 100; i < T; i++) {
      if (i % 7 === 0) {
        const liquid = coins.filter((k) => Number.isFinite(k.c[i]) && k.age[i + 1] >= 60 && k.vol[i + 1] - k.vol[i - 29] > 0)
          .sort((a, b) => b.vol[i + 1] - b.vol[i - 29] - (a.vol[i + 1] - a.vol[i - 29])).slice(0, 30);
        const next = !trend[i] ? [] : liquid.map((k) => ({ k: k.coin, r: k.c[i] / k.c[i - look] - 1 })).filter((x) => x.r > 0).sort((a, b) => b.r - a.r).slice(0, top).map((x) => x.k);
        for (const k of next) if (!held.includes(k)) entries.push(i);
        held = next;
      }
      for (const k of held) {
        let tg = targets.get(k);
        if (!tg) targets.set(k, (tg = new Array(T).fill(0)));
        tg[i] = Math.min(DEFAULT_CONFIG.maxPosition, 0.9 / top);
      }
    }
    const legs = (lag: number) => [...targets].map(([name, tg]): Leg => {
      const k = coins.find((x) => x.coin === name)!;
      const w = tg.map((x, i) => (i > k.last ? 0 : x));
      const leg = buildLeg({ o: k.o, h: k.o, l: k.o, c: k.c }, lag ? [0, ...w.slice(0, -1)] : w, null);
      if (k.last >= 0 && k.last < T - 1) leg.gap[k.last + 1] = -0.3; // dihapus bursa saat dipegang: rugi tambahan 30%
      return leg;
    });
    const now = legs(0), zero = new Array(T).fill(0);
    const run = (l: Leg[], cost: typeof COST) => (l.length ? runPortfolio(l, cost).r : zero);
    return { id: `l${look}/k${top}`, params: { hari: look, jumlah: top }, r1: run(now, COST), r2: run(now, DOUBLE), late: run(legs(1), DOUBLE), entries };
  });
  return assemble({
    tf: "1d", family: "Rotasi antar koin", hypothesis: "Koin teramai yang paling kuat belakangan cenderung tetap memimpin.",
    fails: "Pergantian pemimpin cepat; seluruh pasar turun bersama.",
    note: gone >= 5 ? `${coins.length} koin diuji, ${gone} di antaranya sudah berhenti diperdagangkan` : "BIAS: riwayat koin yang sudah dihapus bursa tidak tersedia",
  }, t, 1, cands, log, sr);
}

export const dsrOf = (r: number[], trials: number[]) => {
  const sd = std(r);
  return sd > 0 ? deflatedSharpe(mean(r) / sd, r.length, skewness(r), kurtosis(r), trials).dsr : null;
};

/** Tahap kedua: koreksi percobaan berganda memakai SEMUA percobaan, lalu vonis. */
export function judgeRow(p: Pending_, trials: number[]): Row {
  const oos = stats(p.r), dsr = dsrOf(p.r, trials);
  const checks: Check[] = [
    { id: "cost2x", label: "untung di data uji dengan biaya dobel", ok: oos.ret > 0 },
    { id: "dsr", label: "bukan kebetulan setelah dikoreksi", ok: (dsr ?? 0) >= NEED_RESEARCH.dsr },
    { id: "pbo", label: "parameter tidak terlalu dipaskan", ok: p.pbo !== null && p.pbo <= NEED_RESEARCH.pbo },
    { id: "recent", label: "untung 2 tahun terakhir", ok: oos.recent > 0 },
    { id: "neighbours", label: "tidak bergantung satu parameter", ok: p.neighbours >= NEED_RESEARCH.neighbours },
    { id: "delay", label: "tetap untung bila order terlambat", ok: p.delayed > 0 },
    { id: "trades", label: `minimal ${NEED_RESEARCH.trades} transaksi`, ok: p.trades >= NEED_RESEARCH.trades },
    { id: "bias", label: "data tanpa bias koin bertahan", ok: !p.note?.startsWith("BIAS") },
  ];
  const { days: _d, r: _r, ...rest } = p;
  void _d; void _r;
  return { ...rest, oos, dsr, checks, passed: checks.every((c) => c.ok) };
}

/** Pembanding pada rentang hari yang sama, ditambah gabungan semua strategi. */
export function benchmarks(tf: string, pair: Pair, rows: Pending_[]): Bench | null {
  const own = rows.filter((r) => r.tf === tf);
  if (!own.length) return null;
  const from = Math.max(...own.map((r) => r.days[0])), to = Math.min(...own.map((r) => r.days[r.days.length - 1]));
  const hold = (bars: Bar[]) => { const d = daily(pair.t, bars.map((b, i) => (i ? b.c / bars[i - 1].c - 1 : 0))); return d.r.filter((_, i) => d.t[i] >= from && d.t[i] <= to); };
  const btc = hold(pair.btc), eth = hold(pair.eth);
  const maps = own.map((r) => new Map(r.days.map((d, i) => [d, r.r[i]])));
  const mix = own[0].days.filter((d) => d >= from && d <= to).map((d) => mean(maps.map((m) => m.get(d) ?? 0)));
  return { tf, from, to, btc: stats(btc), eth: stats(eth), half: stats(btc.map((x, i) => (x + (eth[i] ?? 0)) / 2)), cash: stats(btc.map(() => 0)), combined: mix.length ? stats(mix) : null };
}

/* ---------- mesin yang benar-benar dipakai bot ---------- */
const VARIANTS: [string, Partial<Config>][] = [
  ["bawaan", {}], ["jangkauan pendek", { lookbacks: [4, 11, 42] }], ["jangkauan panjang", { lookbacks: [14, 42, 120] }],
  ["stop sempit", { stopAtr: 2 }], ["stop lebar", { stopAtr: 3.5 }], ["ikut dekat", { trailAtr: 2 }], ["ikut jauh", { trailAtr: 4 }],
  ["target dekat", { takeProfitR: 1.5 }], ["target jauh", { takeProfitR: 3 }],
];

export interface EnginePending { tf: string; base: number[]; walk: number; delayed: number; roundTrips: number; neighbours: number; pbo: number | null; years: number; gaps: number; killed: boolean; days: number }

export async function testEngine(tf: string, data: Record<string, Bar[]>, ms: number, log: (e: Experiment) => void, sr: number[], config: Config = DEFAULT_CONFIG): Promise<EnginePending | null> {
  const runs = [], family = config.market === "futures" ? "Mesin futures" : "Mesin bot";
  for (const [name, change] of VARIANTS) runs.push({ name, change, s: await replay(data, { ...config, ...change }, { stress: 2 }) });
  const late = await replay(data, config, { stress: 2, delay: 1 });
  const base = runs[0].s, T = base.daily.length;
  if (T < WF.train + WF.purge + WF.test) return null;
  // parameter mesin ditetapkan tanpa melihat data, jadi seluruh rentang dinilai
  for (const r of runs) {
    const s = stats(r.s.daily);
    sr.push(s.sharpe / Math.sqrt(365));
    log({ tf, family, id: r.name, params: r.change, sharpe: s.sharpe, ret: r.s.ret, maxDd: r.s.maxDd });
  }
  const wf = walkForward(runs.map((r) => ({ id: r.name, params: {}, r: r.s.daily })), T, { minTrain: WF.train, test: WF.test, purge: WF.purge });
  return {
    tf, base: base.daily, walk: compound(wf.oosR), delayed: compound(late.daily),
    roundTrips: base.roundTrips, neighbours: runs.filter((r) => compound(r.s.daily) > 0).length / runs.length,
    pbo: pbo(runs.map((r) => r.s.daily))?.pbo ?? null, years: (data.BTC[data.BTC.length - 1].t - data.BTC[0].t) / (365 * DAY),
    gaps: Math.max(gapRatio(data.BTC, ms), data.ETH ? gapRatio(data.ETH, ms) : 0), killed: runs[0].s.killed !== null, days: base.days,
  };
}

export function judgeEngine(p: EnginePending, trials: number[]): EngineVerdict {
  const base = stats(p.base), dsr = dsrOf(p.base, trials);
  const checks: Check[] = [
    { id: "cost2x", label: "Uji: untung dengan biaya dobel", ok: base.ret > 0 },
    { id: "walk", label: "Uji: walk-forward untung", ok: p.walk > 0 },
    { id: "dsr", label: "Uji: bukan kebetulan setelah dikoreksi (DSR)", ok: (dsr ?? 0) >= NEED_RESEARCH.dsr },
    { id: "pbo", label: "Uji: parameter tidak terlalu dipaskan (PBO)", ok: p.pbo !== null && p.pbo <= NEED_RESEARCH.pbo },
    { id: "recent", label: "Uji: untung 2 tahun terakhir", ok: base.recent > 0 },
    { id: "neighbours", label: "Uji: tidak bergantung satu parameter", ok: p.neighbours >= NEED_RESEARCH.neighbours },
    { id: "delay", label: "Uji: tetap untung bila order terlambat", ok: p.delayed > 0 },
    { id: "brake", label: "Uji: rem 15% tidak pernah tersentuh", ok: !p.killed },
    { id: "data", label: "Uji: data minimal 3 tahun dan hampir tanpa lubang", ok: p.years >= NEED_RESEARCH.years && p.gaps <= NEED_RESEARCH.gaps },
    { id: "trades", label: `Uji: minimal ${NEED_RESEARCH.trades} transaksi selesai`, ok: p.roundTrips >= NEED_RESEARCH.trades },
  ];
  return { tf: p.tf, base, walk: p.walk, delayed: p.delayed, roundTrips: p.roundTrips, neighbours: p.neighbours, pbo: p.pbo, dsr, mean: p.base.length ? mean(p.base) : 0, sd: p.base.length > 1 ? std(p.base) : 0, checks, passed: checks.every((c) => c.ok) };
}
