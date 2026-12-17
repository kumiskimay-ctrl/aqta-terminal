/**
 * Inti matematika kuantitatif AQUANT LABS. Semua fungsi murni dan deterministik (tanpa data pasar),
 * sehingga dapat diuji dengan jawaban yang diketahui (lihat selftest.ts).
 * Konvensi: ret[t] = ln(c[t]/c[t-1]), ret[0] = 0. Bobot w[t] ditentukan pada close bar t dan
 * menghasilkan return ret[t+1] (tanpa look-ahead).
 */

export const sum = (a: number[]) => a.reduce((s, x) => s + x, 0);
export const mean = (a: number[]) => (a.length ? sum(a) / a.length : NaN);
export function variance(a: number[]) {
  if (a.length < 2) return NaN;
  const m = mean(a);
  return a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1);
}
export const std = (a: number[]) => Math.sqrt(variance(a));
export function cov(a: number[], b: number[]) {
  const n = Math.min(a.length, b.length);
  if (n < 2) return NaN;
  const ma = mean(a.slice(0, n));
  const mb = mean(b.slice(0, n));
  let s = 0;
  for (let i = 0; i < n; i++) s += (a[i] - ma) * (b[i] - mb);
  return s / (n - 1);
}
export function corr(a: number[], b: number[]) {
  const c = cov(a, b);
  const d = std(a.slice(0, Math.min(a.length, b.length))) * std(b.slice(0, Math.min(a.length, b.length)));
  return d > 0 ? c / d : NaN;
}
export function skewness(a: number[]) {
  const m = mean(a);
  const s = std(a);
  if (!(s > 0)) return 0;
  return mean(a.map((x) => ((x - m) / s) ** 3));
}
/** kurtosis mentah (normal = 3) */
export function kurtosis(a: number[]) {
  const m = mean(a);
  const s = std(a);
  if (!(s > 0)) return 3;
  return mean(a.map((x) => ((x - m) / s) ** 4));
}
export function quantile(sorted: number[], p: number) {
  if (!sorted.length) return NaN;
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}
export const sortedCopy = (a: number[]) => [...a].sort((x, y) => x - y);

/** log return; r[0] = 0 agar indeks sejajar dengan harga */
export function logReturns(p: number[]): number[] {
  return p.map((x, i) => (i === 0 || !(x > 0) || !(p[i - 1] > 0) ? 0 : Math.log(x / p[i - 1])));
}
/** rolling mean/std hanya dari data SEBELUM-DAN-TERMASUK t (causal) */
export function rollingMean(x: number[], w: number): number[] {
  const out = new Array(x.length).fill(NaN);
  let s = 0;
  for (let i = 0; i < x.length; i++) {
    s += x[i];
    if (i >= w) s -= x[i - w];
    if (i >= w - 1) out[i] = s / w;
  }
  return out;
}
export function rollingStd(x: number[], w: number): number[] {
  const out = new Array(x.length).fill(NaN);
  for (let i = w - 1; i < x.length; i++) out[i] = std(x.slice(i - w + 1, i + 1));
  return out;
}
export function rollingZ(x: number[], w: number): number[] {
  const m = rollingMean(x, w);
  const s = rollingStd(x, w);
  return x.map((v, i) => (s[i] > 0 ? (v - m[i]) / s[i] : NaN));
}
/** volatilitas EWMA (RiskMetrics) causal: sigma[t] memakai return sampai t */
export function ewmaVol(r: number[], lambda = 0.94, seed = 20): number[] {
  const out = new Array(r.length).fill(NaN);
  if (r.length <= seed) return out;
  let v = variance(r.slice(1, seed + 1));
  for (let i = seed; i < r.length; i++) {
    v = lambda * v + (1 - lambda) * r[i] * r[i];
    out[i] = Math.sqrt(v);
  }
  return out;
}

/* ---------------- aljabar linear kecil ---------------- */
export function solve(A: number[][], b: number[]): number[] {
  const n = A.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-14) throw new Error("Matriks singular");
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i][n];
    for (let k = i + 1; k < n; k++) s -= M[i][k] * x[k];
    x[i] = s / M[i][i];
  }
  return x;
}
export function inverse(A: number[][]): number[][] {
  const n = A.length;
  const cols = Array.from({ length: n }, (_, j) => solve(A, Array.from({ length: n }, (_, i) => (i === j ? 1 : 0))));
  return Array.from({ length: n }, (_, i) => cols.map((c) => c[i]));
}
export const matMul = (A: number[][], B: number[][]) => A.map((r) => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0)));

export interface OlsResult {
  beta: number[];
  se: number[];
  t: number[];
  resid: number[];
  sigma2: number;
  r2: number;
  n: number;
  k: number;
  ssr: number;
}
/** OLS: y = Xb + e. xs = daftar kolom regresor. intercept=true menambah konstanta sebagai koefisien PERTAMA. */
export function ols(y: number[], xs: number[][], intercept = true): OlsResult {
  const n = y.length;
  const cols = intercept ? [new Array(n).fill(1), ...xs] : xs;
  const k = cols.length;
  const XtX = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => cols[i].reduce((s, v, r) => s + v * cols[j][r], 0)));
  const Xty = cols.map((c) => c.reduce((s, v, r) => s + v * y[r], 0));
  const beta = solve(XtX, Xty);
  const resid = y.map((v, r) => v - cols.reduce((s, c, i) => s + beta[i] * c[r], 0));
  const ssr = resid.reduce((s, e) => s + e * e, 0);
  const sigma2 = ssr / Math.max(1, n - k);
  let se = new Array(k).fill(NaN);
  try {
    const inv = inverse(XtX);
    se = inv.map((row, i) => Math.sqrt(Math.max(0, sigma2 * row[i])));
  } catch {
    /* biarkan NaN */
  }
  const my = mean(y);
  const sst = y.reduce((s, v) => s + (v - my) ** 2, 0);
  return { beta, se, t: beta.map((b, i) => b / se[i]), resid, sigma2, r2: sst > 0 ? 1 - ssr / sst : 0, n, k, ssr };
}

/* ---------------- distribusi normal ---------------- */
/** CDF normal baku (West 2005, presisi ~1e-15) */
export function normCdf(x: number): number {
  const xa = Math.abs(x);
  let c: number;
  if (xa > 37) c = 0;
  else {
    const e = Math.exp((-xa * xa) / 2);
    if (xa < 7.07106781186547) {
      let b = 3.52624965998911e-2 * xa + 0.700383064443688;
      b = b * xa + 6.37396220353165;
      b = b * xa + 33.912866078383;
      b = b * xa + 112.079291497871;
      b = b * xa + 221.213596169931;
      b = b * xa + 220.206867912376;
      c = e * b;
      let d = 8.83883476483184e-2 * xa + 1.75566716318264;
      d = d * xa + 16.064177579207;
      d = d * xa + 86.7807322029461;
      d = d * xa + 296.564248779674;
      d = d * xa + 637.333633378831;
      d = d * xa + 793.826512519948;
      d = d * xa + 440.413735824752;
      c = c / d;
    } else {
      let b = xa + 0.65;
      b = xa + 4 / b;
      b = xa + 3 / b;
      b = xa + 2 / b;
      b = xa + 1 / b;
      c = e / b / 2.506628274631;
    }
  }
  return x > 0 ? 1 - c : c;
}
/** invers CDF normal (Acklam, galat relatif < 1.2e-9) dengan satu langkah Halley */
export function normInv(p: number): number {
  if (!(p > 0 && p < 1)) return p <= 0 ? -Infinity : Infinity;
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  let x: number;
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p));
    x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= 1 - pl) {
    const q = p - 0.5;
    const r = q * q;
    x = ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const e = normCdf(x) - p;
  const u = e * Math.sqrt(2 * Math.PI) * Math.exp((x * x) / 2);
  return x - u / (1 + (x * u) / 2);
}

/* ---------------- PRNG deterministik ---------------- */
export function rng(seed: number) {
  let a = seed >>> 0;
  const uni = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const gauss = () => {
    const u = Math.max(uni(), 1e-12);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * uni());
  };
  return { uni, gauss };
}

/* ---------------- optimasi Nelder–Mead ---------------- */
export function nelderMead(f: (x: number[]) => number, x0: number[], step: number[], maxIter = 400, tol = 1e-9) {
  const n = x0.length;
  let S = [x0, ...x0.map((_, i) => x0.map((v, j) => (j === i ? v + step[i] : v)))];
  let F = S.map(f);
  for (let it = 0; it < maxIter; it++) {
    const idx = F.map((_, i) => i).sort((i, j) => F[i] - F[j]);
    S = idx.map((i) => S[i]);
    F = idx.map((i) => F[i]);
    if (Math.abs(F[n] - F[0]) < tol) break;
    const cen = x0.map((_, j) => mean(S.slice(0, n).map((s) => s[j])));
    const at = (c: number) => cen.map((v, j) => v + c * (S[n][j] - v));
    const xr = at(-1);
    const fr = f(xr);
    if (fr < F[0]) {
      const xe = at(-2);
      const fe = f(xe);
      if (fe < fr) (S[n] = xe), (F[n] = fe);
      else (S[n] = xr), (F[n] = fr);
    } else if (fr < F[n - 1]) (S[n] = xr), (F[n] = fr);
    else {
      const xc = fr < F[n] ? at(-0.5) : at(0.5);
      const fc = f(xc);
      if (fc < Math.min(fr, F[n])) (S[n] = xc), (F[n] = fc);
      else for (let i = 1; i <= n; i++) (S[i] = S[0].map((v, j) => v + 0.5 * (S[i][j] - v))), (F[i] = f(S[i]));
    }
  }
  const best = F.indexOf(Math.min(...F));
  return { x: S[best], f: F[best] };
}
