import { mean, nelderMead, variance } from "./math";

export interface GarchFit {
  omega: number;
  alpha: number;
  beta: number;
  persistence: number;
  /** varians tak bersyarat jangka panjang per bar */
  longRunVar: number;
  /** half-life guncangan volatilitas (bar) */
  halfLife: number;
  logLik: number;
  n: number;
  /** varians bersyarat untuk bar berikutnya (T+1) */
  nextVar: number;
  /** varians bersyarat in-sample h[t] (causal: h[t] memakai return sampai t-1) */
  h: number[];
  converged: boolean;
  viable: boolean;
  note: string;
}

/** GARCH(1,1) Gaussian QMLE dengan variance targeting. Return di-demean. */
export function fitGarch(returns: number[]): GarchFit {
  const r0 = returns.slice(1);
  const n = r0.length;
  const m = mean(r0);
  const e = r0.map((x) => x - m);
  const V = variance(e);
  const nll = (p: number[]) => {
    const [a, b] = p;
    if (a < 1e-6 || b < 1e-6 || a + b >= 0.9999) return 1e12;
    const w = V * (1 - a - b);
    let h = V;
    let ll = 0;
    for (let t = 0; t < n; t++) {
      ll += Math.log(h) + (e[t] * e[t]) / h;
      h = w + a * e[t] * e[t] + b * h;
    }
    return 0.5 * ll;
  };
  const best = nelderMead(nll, [0.08, 0.88], [0.03, 0.05], 500);
  const [a, b] = best.x;
  const omega = V * (1 - a - b);
  const hs: number[] = [];
  let h = V;
  for (let t = 0; t < n; t++) {
    hs.push(h);
    h = omega + a * e[t] * e[t] + b * h;
  }
  const pers = a + b;
  const converged = best.f < 1e11;
  const viable = n >= 500 && converged && pers < 0.9995 && a > 0.005;
  return {
    omega,
    alpha: a,
    beta: b,
    persistence: pers,
    longRunVar: omega / (1 - pers),
    halfLife: pers > 0 && pers < 1 ? Math.log(0.5) / Math.log(pers) : Infinity,
    logLik: -best.f - 0.5 * n * Math.log(2 * Math.PI),
    n,
    nextVar: h,
    h: [NaN, ...hs],
    converged,
    viable,
    note: viable ? "GARCH(1,1) layak (n≥500, stasioner, α>0)" : n < 500 ? "Sampel < 500: GARCH tidak layak, dipakai EWMA" : "Estimasi tidak stabil: dipakai EWMA",
  };
}

/** ramalan varians total untuk horizon k bar ke depan */
export function garchForecastVar(g: GarchFit, k: number): number {
  let total = 0;
  for (let i = 0; i < k; i++) total += g.longRunVar + g.persistence ** i * (g.nextVar - g.longRunVar);
  return total;
}
