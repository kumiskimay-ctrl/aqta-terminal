import { kurtosis, mean, normCdf, normInv, quantile, rng, skewness, sortedCopy, std } from "./math";

/**
 * Mesin backtest kuantitatif.
 * Asumsi eksekusi (eksplisit): keputusan dibuat pada CLOSE bar t-1 dan dieksekusi pada OPEN bar t.
 * Return bar t = pos[t-1 akhir] × gap(close t-1 → open t) + pos[t] × intrabar(open t → close t) − biaya − funding.
 * Biaya = (fee + slippage) × |perubahan bobot| pada setiap eksekusi.
 */

export interface Leg {
  /** bobot yang dipegang dari open bar t (hasil keputusan close t-1) */
  pos: number[];
  /** bobot yang dipegang saat close bar t (berbeda dari pos bila terkena stop di dalam bar) */
  endPos: number[];
  /** open_t / close_{t-1} − 1 */
  gap: number[];
  /** close_t / open_t − 1 (sudah disesuaikan bila terkena stop) */
  intra: number[];
  /** funding rate yang DIBAYAR posisi long pada bar t (positif = long membayar); null bila spot */
  fund: number[] | null;
}
export interface Costs {
  feeBps: number;
  slipBps: number;
}
export interface PortfolioResult {
  r: number[];
  gross: number[];
  costs: number[];
  funding: number[];
  turnover: number[];
  /** eksposur bruto per bar */
  exposure: number[];
}

export function runPortfolio(legs: Leg[], cost: Costs): PortfolioResult {
  const T = legs[0].pos.length;
  const c = (cost.feeBps + cost.slipBps) / 1e4;
  const r = new Array(T).fill(0);
  const gross = new Array(T).fill(0);
  const costs = new Array(T).fill(0);
  const funding = new Array(T).fill(0);
  const turnover = new Array(T).fill(0);
  const exposure = new Array(T).fill(0);
  for (let t = 1; t < T; t++) {
    let g = 0;
    let tc = 0;
    let f = 0;
    let to = 0;
    let ex = 0;
    for (const L of legs) {
      const p = L.pos[t];
      const e = L.endPos[t];
      const prev = L.endPos[t - 1];
      const gp = Number.isFinite(L.gap[t]) ? L.gap[t] : 0;
      const ip = Number.isFinite(L.intra[t]) ? L.intra[t] : 0;
      g += prev * gp + p * ip;
      to += Math.abs(p - prev) + Math.abs(e - p);
      ex += Math.abs(p);
      if (L.fund) f -= p * (Number.isFinite(L.fund[t]) ? L.fund[t] : 0);
    }
    tc = to * c;
    gross[t] = g;
    costs[t] = tc;
    funding[t] = f;
    turnover[t] = to;
    exposure[t] = ex;
    r[t] = g + f - tc;
  }
  return { r, gross, costs, funding, turnover, exposure };
}

export interface OhlcLite {
  o: number[];
  h: number[];
  l: number[];
  c: number[];
}
/**
 * Bangun Leg dari target bobot (diputuskan pada close t, berlaku dari open t+1).
 * stopPct > 0: stop loss di dalam bar. Gap melewati stop dieksekusi di open (rugi lebih besar dari stop).
 * Setelah terkena stop, posisi datar sampai target berubah (tidak langsung masuk lagi pada sinyal yang sama).
 */
export function buildLeg(px: OhlcLite, target: number[], fund: number[] | null, stopPct = 0): Leg {
  const T = target.length;
  const pos = new Array(T).fill(0);
  const endPos = new Array(T).fill(0);
  const gap = new Array(T).fill(0);
  const intra = new Array(T).fill(0);
  let entry = NaN;
  let stoppedTarget: number | null = null;
  for (let t = 1; t < T; t++) {
    gap[t] = px.o[t] / px.c[t - 1] - 1;
    let w = Number.isFinite(target[t - 1]) ? target[t - 1] : 0;
    if (stoppedTarget !== null) {
      if (Math.sign(w) !== Math.sign(stoppedTarget) || w === 0) stoppedTarget = null;
      else w = 0;
    }
    pos[t] = w;
    let ip = px.c[t] / px.o[t] - 1;
    let end = w;
    if (w !== 0 && stopPct > 0) {
      if (Math.sign(w) !== Math.sign(pos[t - 1]) || !Number.isFinite(entry)) entry = px.o[t];
      const stopPx = w > 0 ? entry * (1 - stopPct) : entry * (1 + stopPct);
      const hit = w > 0 ? px.l[t] <= stopPx : px.h[t] >= stopPx;
      if (hit) {
        const exitPx = w > 0 ? Math.min(px.o[t], stopPx) : Math.max(px.o[t], stopPx);
        ip = exitPx / px.o[t] - 1;
        end = 0;
        stoppedTarget = w;
      }
    } else if (w === 0) entry = NaN;
    intra[t] = Number.isFinite(ip) ? ip : 0;
    endPos[t] = end;
  }
  return { pos, endPos, gap: gap.map((x) => (Number.isFinite(x) ? x : 0)), intra, fund };
}

/* ---------------- metrik ---------------- */
export interface Metrics {
  bars: number;
  years: number;
  totalReturn: number;
  cagr: number;
  annVol: number;
  sharpe: number;
  sortino: number;
  calmar: number;
  maxDrawdown: number;
  profitFactor: number | null;
  expectancy: number | null;
  winRate: number | null;
  trades: number;
  var95: number;
  cvar95: number;
  recoveryFactor: number;
  sharpeCI: [number, number];
  skew: number;
  kurt: number;
  exposure: number;
  turnoverPerYear: number;
  costDrag: number;
}

export function equityCurve(r: number[]): number[] {
  const eq = [1];
  for (let i = 1; i < r.length; i++) eq.push(eq[i - 1] * (1 + r[i]));
  return eq;
}
export function maxDrawdown(eq: number[]) {
  let peak = eq[0];
  let mdd = 0;
  for (const e of eq) {
    peak = Math.max(peak, e);
    mdd = Math.max(mdd, (peak - e) / peak);
  }
  return mdd;
}

/** Evaluasi deret return per bar (r[0] diabaikan). tradeReturns = return per trade/periode (opsional). */
export function evaluate(rAll: number[], ppy: number, tradeReturns: number[] = [], extra?: { turnover?: number[]; costs?: number[]; exposure?: number[] }): Metrics {
  const r = rAll.slice(1);
  const n = r.length;
  const eq = equityCurve(rAll);
  const end = eq[eq.length - 1];
  const years = n / ppy;
  const m = mean(r);
  const s = std(r);
  const down = Math.sqrt(mean(r.map((x) => Math.min(x, 0) ** 2)));
  const mdd = maxDrawdown(eq);
  const cagr = years > 0 && end > 0 ? end ** (1 / years) - 1 : -1;
  const sr = s > 0 ? m / s : 0;
  const sk = skewness(r);
  const ku = kurtosis(r);
  const seSr = Math.sqrt(Math.max(1e-12, (1 - sk * sr + ((ku - 1) / 4) * sr * sr) / Math.max(1, n - 1)));
  const sorted = sortedCopy(r);
  const v95 = quantile(sorted, 0.05);
  const tail = sorted.filter((x) => x <= v95);
  const gp = r.filter((x) => x > 0).reduce((a, b) => a + b, 0);
  const gl = -r.filter((x) => x < 0).reduce((a, b) => a + b, 0);
  const wins = tradeReturns.filter((x) => x > 0).length;
  const ann = Math.sqrt(ppy);
  return {
    bars: n,
    years,
    totalReturn: end - 1,
    cagr,
    annVol: s * ann,
    sharpe: sr * ann,
    sortino: down > 0 ? (m / down) * ann : 0,
    calmar: mdd > 0 ? cagr / mdd : 0,
    maxDrawdown: mdd,
    profitFactor: gl > 0 ? gp / gl : gp > 0 ? null : 0,
    expectancy: tradeReturns.length ? mean(tradeReturns) : null,
    winRate: tradeReturns.length ? wins / tradeReturns.length : null,
    trades: tradeReturns.length,
    var95: -v95,
    cvar95: tail.length ? -mean(tail) : -v95,
    recoveryFactor: mdd > 0 ? (end - 1) / mdd : 0,
    sharpeCI: [(sr - 1.96 * seSr) * ann, (sr + 1.96 * seSr) * ann],
    skew: sk,
    kurt: ku,
    exposure: extra?.exposure ? mean(extra.exposure.slice(1)) : 0,
    turnoverPerYear: extra?.turnover ? (extra.turnover.reduce((a, b) => a + b, 0) / Math.max(years, 1e-9)) : 0,
    costDrag: extra?.costs ? extra.costs.reduce((a, b) => a + b, 0) / Math.max(years, 1e-9) : 0,
  };
}

/** return per trade dari deret posisi: segmen berurutan dengan tanda sama; return dimajemukkan dari r bar. */
export function tradesFromPos(pos: number[], r: number[]): number[] {
  const out: number[] = [];
  let cur = 1;
  let side = 0;
  for (let t = 1; t < pos.length; t++) {
    const s = Math.sign(pos[t]);
    if (s !== side) {
      if (side !== 0) out.push(cur - 1);
      cur = 1;
      side = s;
    }
    if (side !== 0) cur *= 1 + r[t];
  }
  if (side !== 0) out.push(cur - 1);
  return out;
}

/* ---------------- Sharpe terkoreksi ---------------- */
const EULER = 0.5772156649015329;
/** Probabilistic Sharpe Ratio terhadap SR benchmark (semua per-periode, bukan tahunan) */
export function psr(srHat: number, T: number, skew: number, kurt: number, srBench = 0) {
  const denom = Math.sqrt(Math.max(1e-12, 1 - skew * srHat + ((kurt - 1) / 4) * srHat * srHat));
  return normCdf(((srHat - srBench) * Math.sqrt(T - 1)) / denom);
}
/** Deflated Sharpe Ratio (Bailey & López de Prado 2014). srTrials = SR per-periode semua percobaan. */
export function deflatedSharpe(srHat: number, T: number, skew: number, kurt: number, srTrials: number[]): { dsr: number | null; sr0: number; trials: number; note: string } {
  const N = srTrials.length;
  if (T < 250) return { dsr: null, sr0: 0, trials: N, note: "Sampel < 250 bar: DSR tidak memenuhi syarat" };
  if (N < 2) return { dsr: psr(srHat, T, skew, kurt, 0), sr0: 0, trials: N, note: "Satu percobaan: DSR = PSR terhadap SR 0" };
  const mu = mean(srTrials);
  const V = srTrials.reduce((s, x) => s + (x - mu) ** 2, 0) / (N - 1);
  const sr0 = Math.sqrt(V) * ((1 - EULER) * normInv(1 - 1 / N) + EULER * normInv(1 - 1 / (N * Math.E)));
  return { dsr: psr(srHat, T, skew, kurt, sr0), sr0, trials: N, note: `Dikoreksi untuk ${N} percobaan parameter/strategi` };
}

/* ---------------- Monte Carlo (stationary bootstrap) ---------------- */
export interface McResult {
  sims: number;
  blockLen: number;
  cagr: { p5: number; p50: number; p95: number };
  maxDrawdown: { p5: number; p50: number; p95: number };
  sharpe: { p5: number; p50: number; p95: number };
  probLoss: number;
  probDrawdownOver30: number;
  probDrawdownOver50: number;
  fan: { p5: number[]; p50: number[]; p95: number[] };
  seed: number;
}
export function monteCarlo(rAll: number[], ppy: number, sims = 500, seed = 12345): McResult {
  const r = rAll.slice(1);
  const n = r.length;
  const R = rng(seed);
  const b = Math.max(2, Math.round(n ** (1 / 3)));
  const pNew = 1 / b;
  const cagrs: number[] = [];
  const mdds: number[] = [];
  const srs: number[] = [];
  const pts = 60;
  const idxs = Array.from({ length: pts }, (_, i) => Math.floor(((i + 1) / pts) * n) - 1);
  const fanCols: number[][] = idxs.map(() => []);
  for (let s = 0; s < sims; s++) {
    let eq = 1;
    let peak = 1;
    let mdd = 0;
    let sum = 0;
    let sum2 = 0;
    let cur = Math.floor(R.uni() * n);
    let k = 0;
    for (let i = 0; i < n; i++) {
      if (i > 0 && R.uni() < pNew) cur = Math.floor(R.uni() * n);
      else if (i > 0) cur = (cur + 1) % n;
      const x = r[cur];
      eq *= 1 + x;
      peak = Math.max(peak, eq);
      mdd = Math.max(mdd, (peak - eq) / peak);
      sum += x;
      sum2 += x * x;
      if (i === idxs[k]) fanCols[k++].push(eq);
    }
    const mu = sum / n;
    const sd = Math.sqrt(Math.max(0, sum2 / n - mu * mu));
    const yrs = n / ppy;
    cagrs.push(eq > 0 ? eq ** (1 / yrs) - 1 : -1);
    mdds.push(mdd);
    srs.push(sd > 0 ? (mu / sd) * Math.sqrt(ppy) : 0);
  }
  const q = (a: number[]) => {
    const s = sortedCopy(a);
    return { p5: quantile(s, 0.05), p50: quantile(s, 0.5), p95: quantile(s, 0.95) };
  };
  const fan = { p5: [] as number[], p50: [] as number[], p95: [] as number[] };
  for (const col of fanCols) {
    const s = sortedCopy(col);
    fan.p5.push(quantile(s, 0.05));
    fan.p50.push(quantile(s, 0.5));
    fan.p95.push(quantile(s, 0.95));
  }
  return {
    sims,
    blockLen: b,
    cagr: q(cagrs),
    maxDrawdown: q(mdds),
    sharpe: q(srs),
    probLoss: cagrs.filter((x) => x < 0).length / sims,
    probDrawdownOver30: mdds.filter((x) => x > 0.3).length / sims,
    probDrawdownOver50: mdds.filter((x) => x > 0.5).length / sims,
    fan,
    seed,
  };
}

/* ---------------- kandidat parameter, WFO, validasi terpurge ---------------- */
export interface Candidate {
  id: string;
  params: Record<string, number | string | boolean>;
  r: number[];
  pos?: number[];
}
const sharpeOf = (r: number[]) => {
  const x = r.filter((v) => Number.isFinite(v));
  const s = std(x);
  return s > 0 ? mean(x) / s : 0;
};
/** skor pemilihan parameter: Sharpe per-bar dengan penalti bila hampir tidak pernah berposisi */
function score(r: number[], pos: number[] | undefined, a: number, b: number): number {
  const seg = r.slice(a, b);
  if (seg.length < 30) return -Infinity;
  if (pos) {
    const act = pos.slice(a, b).filter((x) => x !== 0).length / seg.length;
    if (act < 0.05) return -Infinity;
  }
  return sharpeOf(seg);
}

export interface WfoFold {
  trainStart: number;
  trainEnd: number;
  testStart: number;
  testEnd: number;
  chosen: string;
  params: Candidate["params"];
  isSharpe: number;
  oosSharpe: number;
}
export interface WfoResult {
  folds: WfoFold[];
  oosR: number[];
  oosIdx: number[];
  oosPos: number[];
  stability: number;
  modalId: string | null;
  note: string;
}
/** Walk-forward: train (anchored/expanding) → pilih parameter → uji pada jendela OOS setelah celah purge. */
export function walkForward(cands: Candidate[], T: number, opts: { minTrain: number; test: number; purge: number; anchored?: boolean; rollTrain?: number }): WfoResult {
  const folds: WfoFold[] = [];
  const oosR: number[] = [];
  const oosIdx: number[] = [];
  const oosPos: number[] = [];
  let s = opts.minTrain;
  while (s + opts.purge + opts.test <= T) {
    const trainEnd = s;
    const trainStart = opts.anchored === false ? Math.max(1, s - (opts.rollTrain ?? opts.minTrain)) : 1;
    const testStart = trainEnd + opts.purge;
    const testEnd = testStart + opts.test;
    let best: Candidate | null = null;
    let bestScore = -Infinity;
    for (const c of cands) {
      const sc = score(c.r, c.pos, trainStart, trainEnd);
      if (sc > bestScore) (bestScore = sc), (best = c);
    }
    if (best) {
      for (let t = testStart; t < testEnd; t++) {
        oosR.push(best.r[t]);
        oosIdx.push(t);
        oosPos.push(best.pos ? best.pos[t] : 0);
      }
      folds.push({ trainStart, trainEnd, testStart, testEnd, chosen: best.id, params: best.params, isSharpe: bestScore, oosSharpe: sharpeOf(best.r.slice(testStart, testEnd)) });
    }
    s += opts.test;
  }
  const counts = new Map<string, number>();
  for (const f of folds) counts.set(f.chosen, (counts.get(f.chosen) ?? 0) + 1);
  let modal: string | null = null;
  let mc = 0;
  for (const [k, v] of counts) if (v > mc) (modal = k), (mc = v);
  return {
    folds,
    oosR: [0, ...oosR],
    oosIdx,
    oosPos: [0, ...oosPos],
    stability: folds.length ? mc / folds.length : 0,
    modalId: modal,
    note: `Latih ${opts.anchored === false ? "bergulir" : "anchored"} ≥${opts.minTrain} bar, uji ${opts.test} bar, purge ${opts.purge} bar antara latih dan uji. Biaya perpindahan antar parameter antar fold tidak dihitung.`,
  };
}

export interface CvResult {
  k: number;
  purge: number;
  embargo: number;
  foldSharpes: number[];
  meanSharpe: number;
  stability: number;
  oosR: number[];
}
/** Purged K-fold (López de Prado): parameter dipilih pada data di luar fold uji, dengan buang purge sebelum & embargo sesudah fold uji. */
export function purgedKFold(cands: Candidate[], T: number, k: number, purge: number, embargo: number): CvResult {
  const size = Math.floor((T - 1) / k);
  const foldSharpes: number[] = [];
  const chosen: string[] = [];
  const oos: number[] = new Array(T).fill(0);
  for (let f = 0; f < k; f++) {
    const a = 1 + f * size;
    const b = f === k - 1 ? T : a + size;
    let best: Candidate | null = null;
    let bs = -Infinity;
    for (const c of cands) {
      const tr: number[] = [];
      for (let t = 1; t < T; t++) if (t < a - purge || t >= b + embargo) tr.push(c.r[t]);
      const posAct = c.pos ? c.pos.filter((x, i) => i >= 1 && (i < a - purge || i >= b + embargo) && x !== 0).length / Math.max(1, tr.length) : 1;
      const sc = tr.length >= 60 && posAct >= 0.05 ? sharpeOf(tr) : -Infinity;
      if (sc > bs) (bs = sc), (best = c);
    }
    if (best) {
      chosen.push(best.id);
      foldSharpes.push(sharpeOf(best.r.slice(a, b)));
      for (let t = a; t < b; t++) oos[t] = best.r[t];
    }
  }
  const counts = new Map<string, number>();
  for (const c of chosen) counts.set(c, (counts.get(c) ?? 0) + 1);
  return { k, purge, embargo, foldSharpes, meanSharpe: mean(foldSharpes), stability: chosen.length ? Math.max(...counts.values()) / chosen.length : 0, oosR: oos };
}
