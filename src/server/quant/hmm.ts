import { mean, std } from "./math";

/**
 * HMM Gaussian dua keadaan (tenang vs bergejolak) pada return harian, dipasang dengan Baum-Welch (EM) pada skala return distandarkan.
 * Probabilitas keadaan SEKARANG memakai filter maju saja (hanya data sampai t): tidak ada look-ahead. Bukti bahwa dua rezim memang ada
 * diuji dengan BIC melawan satu Gaussian; bila tidak didukung, hasilnya ditandai tidak didukung dan tidak dipakai untuk ukuran posisi.
 */
export interface HmmState { mu: number; sigma: number; persistence: number; expectedDays: number; share: number }
export interface HmmFit {
  calm: HmmState;
  stress: HmmState;
  /** P(bergejolak | data sampai t) untuk tiap t */
  pStress: number[];
  pStressNow: number;
  logLik: number;
  bic: number;
  bicOneState: number;
  /** true bila dua rezim lebih didukung data daripada satu (BIC lebih kecil) dan perbedaan volatilitas berarti */
  supported: boolean;
  iterations: number;
}

const LOG2PI = Math.log(2 * Math.PI);
const lg = (x: number, m: number, s: number) => -0.5 * LOG2PI - Math.log(s) - 0.5 * ((x - m) / s) ** 2;

export function fitHmm2(returns: number[]): HmmFit | null {
  const x = returns.filter((v) => Number.isFinite(v));
  const T = x.length;
  if (T < 250) return null;
  const mu0 = mean(x), sd0 = std(x);
  if (!(sd0 > 0)) return null;
  const z = x.map((v) => (v - mu0) / sd0);
  let m = [0, 0], s = [0.6, 1.6], A = [[0.95, 0.05], [0.1, 0.9]], pi = [0.7, 0.3];
  let prev = -Infinity, it = 0, ll = -Infinity;
  const alpha = Array.from({ length: T }, () => [0, 0]), beta = Array.from({ length: T }, () => [1, 1]), c = new Array(T).fill(1);
  for (; it < 120; it++) {
    // maju (terskala)
    let L = 0;
    for (let t = 0; t < T; t++) {
      const e = [Math.exp(lg(z[t], m[0], s[0])), Math.exp(lg(z[t], m[1], s[1]))];
      for (let j = 0; j < 2; j++) alpha[t][j] = (t === 0 ? pi[j] : alpha[t - 1][0] * A[0][j] + alpha[t - 1][1] * A[1][j]) * e[j];
      const sc = alpha[t][0] + alpha[t][1] || 1e-300;
      c[t] = sc; alpha[t][0] /= sc; alpha[t][1] /= sc; L += Math.log(sc);
    }
    ll = L;
    // mundur
    beta[T - 1] = [1, 1];
    for (let t = T - 2; t >= 0; t--) {
      const e = [Math.exp(lg(z[t + 1], m[0], s[0])), Math.exp(lg(z[t + 1], m[1], s[1]))];
      for (let i = 0; i < 2; i++) beta[t][i] = (A[i][0] * e[0] * beta[t + 1][0] + A[i][1] * e[1] * beta[t + 1][1]) / c[t + 1];
    }
    // E dan M
    const g = alpha.map((a, t) => { const p0 = a[0] * beta[t][0], p1 = a[1] * beta[t][1], q = p0 + p1 || 1e-300; return [p0 / q, p1 / q]; });
    const xi = [[0, 0], [0, 0]];
    for (let t = 0; t < T - 1; t++) {
      const e = [Math.exp(lg(z[t + 1], m[0], s[0])), Math.exp(lg(z[t + 1], m[1], s[1]))];
      let den = 0; const tmp = [[0, 0], [0, 0]];
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { tmp[i][j] = alpha[t][i] * A[i][j] * e[j] * beta[t + 1][j]; den += tmp[i][j]; }
      den = den || 1e-300;
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) xi[i][j] += tmp[i][j] / den;
    }
    pi = [g[0][0], g[0][1]];
    for (let i = 0; i < 2; i++) { const r = xi[i][0] + xi[i][1] || 1e-300; A[i] = [xi[i][0] / r, xi[i][1] / r]; }
    for (let j = 0; j < 2; j++) {
      let w = 0, sx = 0;
      for (let t = 0; t < T; t++) { w += g[t][j]; sx += g[t][j] * z[t]; }
      m[j] = sx / (w || 1e-300);
      let sv = 0;
      for (let t = 0; t < T; t++) sv += g[t][j] * (z[t] - m[j]) ** 2;
      s[j] = Math.max(0.05, Math.sqrt(sv / (w || 1e-300)));
    }
    if (Math.abs(ll - prev) < 1e-7) { it++; break; }
    prev = ll;
  }
  // urutkan: keadaan 0 = tenang (sigma kecil)
  const ord = s[0] <= s[1] ? [0, 1] : [1, 0];
  const mm = ord.map((i) => m[i]), ss = ord.map((i) => s[i]);
  const AA = [[A[ord[0]][ord[0]], A[ord[0]][ord[1]]], [A[ord[1]][ord[0]], A[ord[1]][ord[1]]]];
  const pStress = alpha.map((a) => a[ord[1]]);
  // distribusi stasioner dan BIC
  const stay = (i: number) => Math.min(0.9999, AA[i][i]);
  const p01 = AA[0][1], p10 = AA[1][0];
  const share1 = p01 + p10 > 0 ? p01 / (p01 + p10) : 0.5;
  const k2 = 2 * 2 + 2 + 1, k1 = 2; // 2 mean + 2 sigma + 2 transisi + 1 awal ; 1 mean + 1 sigma
  const ll1 = z.reduce((a, v) => a + lg(v, 0, 1), 0);
  const bic2 = -2 * ll + k2 * Math.log(T), bic1 = -2 * ll1 + k1 * Math.log(T);
  const ratio = ss[1] / ss[0];
  const mk = (i: number, share: number): HmmState => ({ mu: mu0 + mm[i] * sd0, sigma: ss[i] * sd0, persistence: AA[i][i], expectedDays: 1 / (1 - stay(i)), share });
  return {
    calm: mk(0, 1 - share1), stress: mk(1, share1), pStress, pStressNow: pStress[T - 1], logLik: ll, bic: bic2, bicOneState: bic1,
    supported: bic2 < bic1 - 6 && ratio > 1.4 && AA[0][0] > 0.6 && AA[1][1] > 0.6, iterations: it,
  };
}
