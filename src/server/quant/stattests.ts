import { mean, normCdf, ols, solve, std, variance, inverse, matMul } from "./math";

/** Uji stasioneritas, kointegrasi (Engle–Granger, Johansen), dan Ornstein–Uhlenbeck. */

export interface AdfResult {
  tau: number;
  lags: number;
  n: number;
  /** nilai kritis untuk tau */
  crit: { p1: number; p5: number; p10: number };
  reject: "1%" | "5%" | "10%" | "tidak";
  pValue: number | null;
}

/** p-value ADF (MacKinnon 1994, kasus konstanta, N=1) — sama dengan statsmodels.mackinnonp */
function adfP(tau: number): number {
  if (tau > 2.74) return 1;
  if (tau < -18.83) return 0;
  const c = tau <= -1.61 ? [2.1659, 1.4412, 0.038269] : [1.7339, 0.93202, -0.12745, -0.010368];
  return normCdf(c.reduce((s, v, i) => s + v * tau ** i, 0));
}

function adfRegression(x: number[], p: number, constant: boolean, start: number) {
  const dy: number[] = x.map((v, i) => (i ? v - x[i - 1] : 0));
  const idx: number[] = [];
  for (let t = start; t < x.length; t++) idx.push(t);
  const y = idx.map((t) => dy[t]);
  const cols: number[][] = [idx.map((t) => x[t - 1])];
  for (let l = 1; l <= p; l++) cols.push(idx.map((t) => dy[t - l]));
  const res = ols(y, cols, constant);
  const g = constant ? 1 : 0;
  return { tau: res.t[g], res, n: idx.length };
}

/** Augmented Dickey–Fuller; lag dipilih dengan AIC pada sampel bersama. */
export function adf(x: number[], opts: { constant?: boolean; maxLag?: number; critKind?: "adf" | "eg" } = {}): AdfResult {
  const constant = opts.constant ?? true;
  const T = x.length;
  const maxLag = Math.min(opts.maxLag ?? Math.floor(12 * (T / 100) ** 0.25), Math.floor(T / 4));
  let bestP = 0;
  let bestAic = Infinity;
  for (let p = 0; p <= maxLag; p++) {
    try {
      const r = adfRegression(x, p, constant, maxLag + 1);
      const aic = r.n * Math.log(r.res.ssr / r.n) + 2 * r.res.k;
      if (aic < bestAic) {
        bestAic = aic;
        bestP = p;
      }
    } catch {
      /* lag tak valid */
    }
  }
  const r = adfRegression(x, bestP, constant, bestP + 1);
  const crit = opts.critKind === "eg" ? egCrit(r.n) : adfCrit(r.n, constant);
  const reject = r.tau < crit.p1 ? "1%" : r.tau < crit.p5 ? "5%" : r.tau < crit.p10 ? "10%" : "tidak";
  return { tau: r.tau, lags: bestP, n: r.n, crit, reject, pValue: opts.critKind === "eg" ? null : constant ? adfP(r.tau) : null };
}

/** MacKinnon (2010) response surface: crit = b0 + b1/T + b2/T^2 */
function rs(T: number, c: [number, number, number]) {
  return c[0] + c[1] / T + c[2] / (T * T);
}
function adfCrit(T: number, constant: boolean) {
  return constant
    ? { p1: rs(T, [-3.43035, -6.5393, -16.786]), p5: rs(T, [-2.86154, -2.8903, -4.234]), p10: rs(T, [-2.56677, -1.5384, -2.809]) }
    : { p1: rs(T, [-2.56574, -2.2358, -3.627]), p5: rs(T, [-1.94100, -0.2686, -3.365]), p10: rs(T, [-1.61682, 0.2656, -2.714]) };
}
/** nilai kritis Engle–Granger, 2 variabel, konstanta pada regresi kointegrasi (MacKinnon 2010) */
function egCrit(T: number) {
  return { p1: rs(T, [-3.89644, -10.9519, -22.527]), p5: rs(T, [-3.33613, -6.1101, -6.823]), p10: rs(T, [-3.04445, -4.2412, -2.72]) };
}

export interface EgResult {
  /** y = alpha + beta * x + e (arah utama y~x; tidak memilih arah terbaik agar ukuran uji tidak membengkak) */
  alpha: number;
  beta: number;
  adf: AdfResult;
  r2: number;
  cointegrated: boolean;
  /** tau uji arah sebaliknya (x~y) sebagai uji ketahanan */
  reverseTau: number;
  reverseAgrees: boolean;
  spread: number[];
}
/** Engle–Granger dua langkah. Regresi kointegrasi y~x; ADF pada residual (tanpa konstanta, nilai kritis MacKinnon 2010). */
export function engleGranger(y: number[], x: number[]): EgResult {
  const n = Math.min(y.length, x.length);
  const yy = y.slice(-n);
  const xx = x.slice(-n);
  const a = ols(yy, [xx], true);
  const b = ols(xx, [yy], true);
  const adfA = adf(a.resid, { constant: false, critKind: "eg" });
  const adfB = adf(b.resid, { constant: false, critKind: "eg" });
  return {
    alpha: a.beta[0],
    beta: a.beta[1],
    adf: adfA,
    r2: a.r2,
    cointegrated: adfA.reject === "1%" || adfA.reject === "5%",
    reverseTau: adfB.tau,
    reverseAgrees: adfB.reject === "1%" || adfB.reject === "5%",
    spread: a.resid,
  };
}

export interface JohansenResult {
  eigenvalues: [number, number];
  traceStat: [number, number];
  /** nilai kritis [90%, 95%, 99%] untuk r=0 dan r<=1 (kasus konstanta tak terbatas) */
  traceCrit: [[number, number, number], [number, number, number]];
  rank: 0 | 1 | 2;
  /** vektor kointegrasi dinormalkan: y + b2 * x  => hedge ratio = -b2 */
  hedgeRatio: number;
  lagsDiff: number;
  n: number;
}
/** Uji trace Johansen untuk 2 seri (VECM dengan konstanta tak terbatas). */
export function johansen(y: number[], x: number[], lagsDiff = 1): JohansenResult {
  const n = Math.min(y.length, x.length);
  const Y = [y.slice(-n), x.slice(-n)];
  const dY = Y.map((s) => s.map((v, i) => (i ? v - s[i - 1] : 0)));
  const start = lagsDiff + 1;
  const idx: number[] = [];
  for (let t = start; t < n; t++) idx.push(t);
  const Z: number[][] = [];
  for (let l = 1; l <= lagsDiff; l++) for (const d of dY) Z.push(idx.map((t) => d[t - l]));
  const R0 = dY.map((d) => ols(idx.map((t) => d[t]), Z, true).resid);
  const R1 = Y.map((s) => ols(idx.map((t) => s[t - 1]), Z, true).resid);
  const T = idx.length;
  const S = (A: number[][], B: number[][]) => A.map((a) => B.map((b) => a.reduce((s, v, i) => s + v * b[i], 0) / T));
  const S00 = S(R0, R0);
  const S01 = S(R0, R1);
  const S10 = S(R1, R0);
  const S11 = S(R1, R1);
  const M = matMul(matMul(inverse(S11), S10), matMul(inverse(S00), S01));
  const tr = M[0][0] + M[1][1];
  const det = M[0][0] * M[1][1] - M[0][1] * M[1][0];
  const disc = Math.sqrt(Math.max(0, (tr * tr) / 4 - det));
  const l1 = tr / 2 + disc;
  const l2 = tr / 2 - disc;
  const clamp = (v: number) => Math.min(Math.max(v, 1e-12), 0.999999);
  const trace0 = -T * (Math.log(1 - clamp(l1)) + Math.log(1 - clamp(l2)));
  const trace1 = -T * Math.log(1 - clamp(l2));
  // vektor eigen untuk l1: (M - l1 I) v = 0
  let v: [number, number];
  if (Math.abs(M[0][1]) > 1e-14) v = [-M[0][1], M[0][0] - l1];
  else v = [l1 - M[1][1], M[1][0]];
  const b2 = v[1] / v[0];
  const crit: [[number, number, number], [number, number, number]] = [
    [13.4294, 15.4943, 19.9349],
    [2.7055, 3.8415, 6.6349],
  ];
  const rank: 0 | 1 | 2 = trace0 < crit[0][1] ? 0 : trace1 < crit[1][1] ? 1 : 2;
  return { eigenvalues: [l1, l2], traceStat: [trace0, trace1], traceCrit: crit, rank, hedgeRatio: -b2, lagsDiff, n: T };
}

export interface OuResult {
  /** koefisien AR(1): s_t = a + phi s_{t-1} + e */
  phi: number;
  mu: number;
  /** kecepatan reversi per bar */
  theta: number;
  halfLife: number;
  /** simpangan baku keseimbangan */
  sigmaEq: number;
  meanReverting: boolean;
}
export function fitOU(s: number[]): OuResult {
  const r = ols(s.slice(1), [s.slice(0, -1)], true);
  const phi = r.beta[1];
  const a = r.beta[0];
  const mr = phi > 0 && phi < 1;
  const theta = mr ? -Math.log(phi) : 0;
  return { phi, mu: mr ? a / (1 - phi) : mean(s), theta, halfLife: mr ? Math.LN2 / theta : Infinity, sigmaEq: mr ? Math.sqrt(r.sigma2 / (1 - phi * phi)) : std(s), meanReverting: mr };
}

/** Variance ratio Lo–MacKinlay VR(q): >1 trending, <1 mean-reverting. Statistik z homoskedastik. */
export function varianceRatio(r: number[], q: number) {
  const n = r.length;
  const m = mean(r);
  const v1 = variance(r);
  const rq: number[] = [];
  for (let i = q - 1; i < n; i++) {
    let s = 0;
    for (let j = 0; j < q; j++) s += r[i - j];
    rq.push(s);
  }
  const vq = rq.reduce((s, x) => s + (x - q * m) ** 2, 0) / (rq.length - 1) / q;
  const vr = vq / v1;
  const z = (vr - 1) / Math.sqrt((2 * (2 * q - 1) * (q - 1)) / (3 * q * n));
  return { vr, z };
}
export { solve };
