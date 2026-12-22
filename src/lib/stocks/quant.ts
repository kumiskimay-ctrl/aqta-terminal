/**
 * Analisis kuantitatif saham dari harga harian. Murni dan deterministik; tidak ada angka karangan.
 * Semua deret berurutan dari lama ke baru. Hari bursa ≈ 252 per tahun.
 */
import { computeMoneyFlow, type MoneyFlow } from "./moneyFlow";

export interface Bars {
  t: number[]; // epoch detik
  close: number[];
  high: number[];
  low: number[];
  volume: number[];
}

export const TD = 252;
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const mean = (a: number[]) => (a.length ? sum(a) / a.length : NaN);
const std = (a: number[]) => {
  if (a.length < 2) return NaN;
  const m = mean(a);
  return Math.sqrt(sum(a.map((x) => (x - m) ** 2)) / (a.length - 1));
};
const fin = (x: number) => (Number.isFinite(x) ? x : null);
const last = <T,>(a: T[]) => a[a.length - 1];

export const logReturns = (c: number[]) => c.slice(1).map((x, i) => Math.log(x / c[i]));
export const simpleReturns = (c: number[]) => c.slice(1).map((x, i) => x / c[i] - 1);

export function sma(c: number[], n: number): number | null {
  return c.length >= n ? mean(c.slice(-n)) : null;
}
function emaSeries(c: number[], n: number): number[] {
  const k = 2 / (n + 1);
  const out: number[] = [];
  c.forEach((x, i) => out.push(i === 0 ? x : x * k + out[i - 1] * (1 - k)));
  return out;
}
/** RSI Wilder 14. */
export function rsi(c: number[], n = 14): number | null {
  if (c.length < n + 1) return null;
  let g = 0;
  let l = 0;
  for (let i = 1; i <= n; i++) {
    const d = c[i] - c[i - 1];
    if (d >= 0) g += d;
    else l -= d;
  }
  g /= n;
  l /= n;
  for (let i = n + 1; i < c.length; i++) {
    const d = c[i] - c[i - 1];
    g = (g * (n - 1) + Math.max(d, 0)) / n;
    l = (l * (n - 1) + Math.max(-d, 0)) / n;
  }
  return l === 0 ? (g === 0 ? 50 : 100) : 100 - 100 / (1 + g / l);
}
export function macd(c: number[]): { macd: number; signal: number; hist: number } | null {
  if (c.length < 35) return null;
  const e12 = emaSeries(c, 12);
  const e26 = emaSeries(c, 26);
  const line = c.map((_, i) => e12[i] - e26[i]);
  const sig = emaSeries(line, 9);
  return { macd: last(line), signal: last(sig), hist: last(line) - last(sig) };
}
/** ATR Wilder 14. */
export function atr(b: Bars, n = 14): number | null {
  const L = b.close.length;
  if (L < n + 1) return null;
  const tr = (i: number) => Math.max(b.high[i] - b.low[i], Math.abs(b.high[i] - b.close[i - 1]), Math.abs(b.low[i] - b.close[i - 1]));
  let a = mean(Array.from({ length: n }, (_, k) => tr(k + 1)));
  for (let i = n + 2; i < L; i++) a = (a * (n - 1) + tr(i)) / n;
  return a;
}
export function maxDrawdown(c: number[]): { max: number; current: number } {
  let peak = -Infinity;
  let mdd = 0;
  for (const x of c) {
    peak = Math.max(peak, x);
    mdd = Math.min(mdd, x / peak - 1);
  }
  return { max: mdd, current: last(c) / Math.max(...c) - 1 };
}
/** Beta, korelasi, dan alpha tahunan (OLS pada return harian, sejajar indeks). */
export function betaStats(r: number[], m: number[]): { beta: number; corr: number; alphaAnn: number; n: number } | null {
  const n = Math.min(r.length, m.length);
  if (n < 60) return null;
  const a = r.slice(-n);
  const b = m.slice(-n);
  const ma = mean(a);
  const mb = mean(b);
  let cov = 0;
  let vb = 0;
  let va = 0;
  for (let i = 0; i < n; i++) {
    cov += (a[i] - ma) * (b[i] - mb);
    vb += (b[i] - mb) ** 2;
    va += (a[i] - ma) ** 2;
  }
  if (vb === 0 || va === 0) return null;
  const beta = cov / vb;
  return { beta, corr: cov / Math.sqrt(va * vb), alphaAnn: (ma - beta * mb) * TD, n };
}
/** VaR dan CVaR historis (kerugian dinyatakan negatif). */
export function histVar(r: number[], p = 0.95): { var: number; cvar: number } | null {
  if (r.length < 60) return null;
  const s = [...r].sort((x, y) => x - y);
  const k = Math.max(0, Math.floor((1 - p) * s.length) - 1);
  return { var: s[k], cvar: mean(s.slice(0, k + 1)) };
}
/** Swing high/low (pivot dengan jendela w di kedua sisi) pada lookback terakhir. */
export function pivots(b: Bars, w = 5, lookback = 160): { supports: number[]; resistances: number[] } {
  const L = b.close.length;
  const from = Math.max(w, L - lookback);
  const sup: number[] = [];
  const res: number[] = [];
  for (let i = from; i < L - w; i++) {
    const lo = b.low.slice(i - w, i + w + 1);
    const hi = b.high.slice(i - w, i + w + 1);
    if (b.low[i] === Math.min(...lo)) sup.push(b.low[i]);
    if (b.high[i] === Math.max(...hi)) res.push(b.high[i]);
  }
  return { supports: sup, resistances: res };
}

export type Regime = "Uptrend kuat" | "Uptrend" | "Sideways" | "Downtrend" | "Downtrend kuat" | "Data kurang";

export interface QuantResult {
  n: number;
  from: number;
  to: number;
  price: number;
  ret: { d1: number | null; w1: number | null; m1: number | null; m3: number | null; m6: number | null; y1: number | null };
  volAnn: number | null;
  vol60Ann: number | null;
  /** Rasio Sharpe memakai bunga bebas risiko asumsi sistem (rf) */
  sharpe: number | null;
  rf: number;
  maxDD: number | null;
  curDD: number | null;
  var95: number | null;
  cvar95: number | null;
  beta: number | null;
  corr: number | null;
  alphaAnn: number | null;
  sma20: number | null;
  sma50: number | null;
  sma200: number | null;
  rsi14: number | null;
  macd: { macd: number; signal: number; hist: number } | null;
  atr14: number | null;
  atrPct: number | null;
  boll: { upper: number; lower: number; pctB: number } | null;
  z200: number | null;
  hi52: number | null;
  lo52: number | null;
  pos52: number | null;
  support: number | null;
  resistance: number | null;
  avgValue20: number | null;
  volRatio: number | null;
  regime: Regime;
  flow: MoneyFlow | null;
  score: { total: number; parts: { name: string; pts: number; max: number; why: string }[] } | null;
  notes: string[];
}

const retN = (c: number[], n: number) => (c.length > n ? c[c.length - 1] / c[c.length - 1 - n] - 1 : null);

export function regimeOf(price: number, s50: number | null, s200: number | null): Regime {
  if (s50 == null || s200 == null) return "Data kurang";
  if (price > s50 && s50 > s200) return price > s50 * 1.05 ? "Uptrend kuat" : "Uptrend";
  if (price < s50 && s50 < s200) return price < s50 * 0.95 ? "Downtrend kuat" : "Downtrend";
  return "Sideways";
}

/**
 * Skor kuantitatif transparan 0–100 (bukan prediksi): momentum 25, tren 25, risiko 25, kekuatan relatif vs IHSG 25.
 * Tiap bagian menyebut alasannya sehingga bisa diperiksa.
 */
export function quantScore(q: Omit<QuantResult, "score" | "notes">): QuantResult["score"] {
  if (q.n < 130) return null;
  const parts: { name: string; pts: number; max: number; why: string }[] = [];
  const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
  const mom = q.ret.m6 ?? q.ret.m3;
  const momPts = mom == null ? 12.5 : clamp(12.5 + mom * 50, 0, 25);
  parts.push({ name: "Momentum", pts: momPts, max: 25, why: mom == null ? "return 3/6 bulan tidak tersedia (netral)" : `return ${q.ret.m6 != null ? "6" : "3"} bulan ${(mom * 100).toFixed(1)}%` });
  const trendPts = { "Uptrend kuat": 25, Uptrend: 20, Sideways: 12.5, Downtrend: 5, "Downtrend kuat": 0, "Data kurang": 12.5 }[q.regime];
  parts.push({ name: "Tren", pts: trendPts, max: 25, why: `rezim ${q.regime} (harga vs SMA50/SMA200)` });
  const v = q.volAnn;
  const dd = q.maxDD;
  const volPts = v == null ? 6 : clamp(12.5 - (v - 0.2) * 31.25, 0, 12.5);
  const ddPts = dd == null ? 6 : clamp(12.5 + (dd + 0.2) * 31.25, 0, 12.5);
  parts.push({ name: "Risiko", pts: volPts + ddPts, max: 25, why: `volatilitas ${v == null ? "–" : (v * 100).toFixed(0) + "%"}/thn, drawdown maks ${dd == null ? "–" : (dd * 100).toFixed(0) + "%"} (semakin rendah semakin tinggi skor)` });
  parts.push({ name: "Relatif vs IHSG", pts: q.alphaAnn == null ? 12.5 : clamp(12.5 + q.alphaAnn * 50, 0, 25), max: 25, why: q.alphaAnn == null ? "alpha tidak tersedia (netral)" : `alpha tahunan ${(q.alphaAnn * 100).toFixed(1)}% terhadap IHSG` });
  const total = Math.round(parts.reduce((a, p) => a + p.pts, 0));
  return { total, parts: parts.map((p) => ({ ...p, pts: Math.round(p.pts * 10) / 10 })) };
}

export function computeQuant(b: Bars, bench?: { t: number[]; close: number[] } | null, rf = 0.065): QuantResult | null {
  const c = b.close;
  if (c.length < 30) return null;
  const notes: string[] = [];
  const price = last(c);
  const lr = logReturns(c);
  const sr = simpleReturns(c);
  const w = (n: number) => lr.slice(-n);
  const volAnn = lr.length >= 60 ? std(lr.slice(-TD)) * Math.sqrt(TD) : null;
  const vol60 = lr.length >= 60 ? std(w(60)) * Math.sqrt(TD) : null;
  const yr = c.slice(-TD);
  const dd = maxDrawdown(yr);
  const annRet = lr.length >= 60 ? mean(lr.slice(-TD)) * TD : null;
  const sharpe = annRet != null && volAnn ? (annRet - rf) / volAnn : null;

  // Sejajarkan return saham dan IHSG per tanggal (hindari salah geser karena hari libur berbeda).
  let bs: ReturnType<typeof betaStats> = null;
  if (bench && bench.close.length > 60) {
    const m = new Map<number, number>();
    bench.t.forEach((t, i) => m.set(Math.floor(t / 86400), bench.close[i]));
    const xs: number[] = [];
    const ys: number[] = [];
    let pa: number | null = null;
    let pb: number | null = null;
    b.t.forEach((t, i) => {
      const bv = m.get(Math.floor(t / 86400));
      if (bv == null) return;
      if (pa != null && pb != null) {
        xs.push(c[i] / pa - 1);
        ys.push(bv / pb - 1);
      }
      pa = c[i];
      pb = bv;
    });
    bs = betaStats(xs.slice(-TD), ys.slice(-TD));
    if (!bs) notes.push("Beta/alpha vs IHSG tidak dihitung: irisan tanggal dengan IHSG kurang dari 60 hari.");
  } else notes.push("Data IHSG tidak tersedia: beta dan alpha tidak dihitung.");

  const m12 = c.slice(-20);
  const sd20 = std(m12);
  const s20 = sma(c, 20);
  const boll = s20 != null && sd20 > 0 ? { upper: s20 + 2 * sd20, lower: s20 - 2 * sd20, pctB: (price - (s20 - 2 * sd20)) / (4 * sd20) } : null;
  const s200 = sma(c, 200);
  const sd200 = c.length >= 200 ? std(c.slice(-200)) : NaN;
  const at = atr(b);
  const h52 = Math.max(...b.high.slice(-TD));
  const l52 = Math.min(...b.low.slice(-TD));
  const pv = pivots(b);
  const supp = pv.supports.filter((x) => x < price).sort((x, y) => y - x)[0] ?? null;
  const resi = pv.resistances.filter((x) => x > price).sort((x, y) => x - y)[0] ?? null;
  const hv = histVar(sr.slice(-TD));
  const v20 = b.volume.slice(-20);
  const val20 = mean(c.slice(-20).map((x, i) => x * v20[i]));
  const avgVol20 = mean(v20);
  if (c.length < 200) notes.push(`Riwayat hanya ${c.length} hari: SMA200, z-score 200 hari dan sebagian skor tidak lengkap.`);

  const base = {
    n: c.length,
    from: b.t[0],
    to: last(b.t),
    price,
    ret: { d1: retN(c, 1), w1: retN(c, 5), m1: retN(c, 21), m3: retN(c, 63), m6: retN(c, 126), y1: retN(c, TD) },
    volAnn: fin(volAnn ?? NaN),
    vol60Ann: fin(vol60 ?? NaN),
    sharpe: fin(sharpe ?? NaN),
    rf,
    maxDD: c.length >= 60 ? dd.max : null,
    curDD: c.length >= 60 ? dd.current : null,
    var95: hv?.var ?? null,
    cvar95: hv?.cvar ?? null,
    beta: bs?.beta ?? null,
    corr: bs?.corr ?? null,
    alphaAnn: bs?.alphaAnn ?? null,
    sma20: s20,
    sma50: sma(c, 50),
    sma200: s200,
    rsi14: rsi(c),
    macd: macd(c),
    atr14: at,
    atrPct: at != null ? at / price : null,
    boll,
    z200: s200 != null && sd200 > 0 ? (price - s200) / sd200 : null,
    hi52: c.length >= 60 ? h52 : null,
    lo52: c.length >= 60 ? l52 : null,
    pos52: c.length >= 60 && h52 > l52 ? (price - l52) / (h52 - l52) : null,
    support: supp,
    resistance: resi,
    avgValue20: fin(val20),
    volRatio: avgVol20 > 0 ? last(b.volume) / avgVol20 : null,
    regime: regimeOf(price, sma(c, 50), s200),
    flow: computeMoneyFlow(b),
  };
  return { ...base, score: quantScore(base), notes };
}
