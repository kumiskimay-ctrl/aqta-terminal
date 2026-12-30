import { mean } from "./math";

/**
 * Probability of Backtest Overfitting (Bailey, Borwein, López de Prado, Zhu) lewat CSCV.
 * Matriks return per bar untuk N kandidat (mis. grid parameter) dibagi S blok berurutan. Untuk setiap pembagian S/2 blok sebagai
 * in-sample (IS) dan sisanya out-of-sample (OOS): pilih kandidat dengan Sharpe IS terbaik, lihat peringkat relatifnya di OOS.
 * PBO = peluang kandidat terbaik IS berada di bawah median OOS (logit ≤ 0). Nilai ≈ 0,5 berarti pemilihan parameter tidak lebih baik dari undian.
 */
export interface PboResult {
  pbo: number;
  /** kemiringan regresi Sharpe OOS terhadap Sharpe IS dari kandidat terpilih; negatif = makin bagus IS makin buruk OOS */
  degradationSlope: number;
  /** peluang kandidat terpilih IS rugi (Sharpe OOS < 0) */
  probLoss: number;
  /** median Sharpe OOS kandidat terpilih (per bar) */
  medianOos: number;
  combos: number;
  candidates: number;
  blocks: number;
  note: string;
}

function combinations(n: number, k: number): number[][] {
  const out: number[][] = [];
  const cur: number[] = [];
  const rec = (start: number) => {
    if (cur.length === k) { out.push([...cur]); return; }
    for (let i = start; i <= n - (k - cur.length); i++) { cur.push(i); rec(i + 1); cur.pop(); }
  };
  rec(0);
  return out;
}

export function pbo(returns: number[][], blocks = 16): PboResult | null {
  const N = returns.length;
  if (N < 4) return null;
  const T0 = Math.min(...returns.map((r) => r.length));
  const S = blocks % 2 === 0 ? blocks : blocks - 1;
  const L = Math.floor(T0 / S);
  if (L < 10) return null;
  // agregat per blok: jumlah, jumlah kuadrat, banyak bar (NaN dianggap 0)
  const agg = returns.map((r) => Array.from({ length: S }, (_, b) => {
    let s = 0, q = 0;
    for (let t = b * L; t < (b + 1) * L; t++) { const v = Number.isFinite(r[t]) ? r[t] : 0; s += v; q += v * v; }
    return { s, q, n: L };
  }));
  const sharpe = (c: number, bl: number[]) => {
    let s = 0, q = 0, n = 0;
    for (const b of bl) { const a = agg[c][b]; s += a.s; q += a.q; n += a.n; }
    const m = s / n, v = q / n - m * m;
    return v > 1e-18 ? m / Math.sqrt(v) : 0;
  };
  const all = Array.from({ length: S }, (_, i) => i);
  const combos = combinations(S, S / 2);
  const logits: number[] = [], isSr: number[] = [], oosSr: number[] = [];
  for (const isB of combos) {
    const inSet = new Set(isB);
    const oosB = all.filter((b) => !inSet.has(b));
    let best = 0, bestV = -Infinity;
    const is = new Array(N), oo = new Array(N);
    for (let c = 0; c < N; c++) { is[c] = sharpe(c, isB); oo[c] = sharpe(c, oosB); if (is[c] > bestV) { bestV = is[c]; best = c; } }
    // peringkat relatif OOS kandidat terpilih (rata-rata bila seri), dalam (0,1)
    let below = 0, ties = 0;
    for (let c = 0; c < N; c++) { if (oo[c] < oo[best]) below++; else if (oo[c] === oo[best] && c !== best) ties++; }
    const w = (below + 0.5 * ties + 0.5) / (N + 1);
    logits.push(Math.log(w / (1 - w)));
    isSr.push(is[best]);
    oosSr.push(oo[best]);
  }
  const pboV = logits.filter((l) => l <= 0).length / logits.length;
  const mx = mean(isSr), my = mean(oosSr);
  let sxy = 0, sxx = 0;
  for (let i = 0; i < isSr.length; i++) { sxy += (isSr[i] - mx) * (oosSr[i] - my); sxx += (isSr[i] - mx) ** 2; }
  const slope = sxx > 1e-18 ? sxy / sxx : 0;
  const sorted = [...oosSr].sort((a, b) => a - b);
  const med = sorted[sorted.length >> 1];
  const probLoss = oosSr.filter((v) => v < 0).length / oosSr.length;
  const note = pboV >= 0.5 ? "Pemilihan parameter terbaik di data latih tidak lebih baik dari undian di data uji: indikasi overfitting kuat."
    : pboV >= 0.25 ? "Ada risiko overfitting sedang: parameter terbaik di data latih sering turun peringkat di data uji."
    : "Parameter terbaik di data latih umumnya tetap baik di data uji (risiko overfitting rendah).";
  return { pbo: pboV, degradationSlope: slope, probLoss, medianOos: med, combos: combos.length, candidates: N, blocks: S, note };
}
