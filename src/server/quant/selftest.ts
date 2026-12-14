import { buildLeg, deflatedSharpe, equityCurve, evaluate, maxDrawdown, monteCarlo, runPortfolio, walkForward, type Candidate } from "./backtest";
import { normCdf, normInv, ols, rng } from "./math";
import { fitGarch } from "./garch";
import { adf, engleGranger, fitOU, johansen } from "./stattests";
import { buildTsmom, prepAsset } from "./strategies";
import type { BarSeries } from "./data";

/**
 * Uji mandiri dengan data SIMULASI yang jawabannya diketahui. Simulasi hanya dipakai di sini untuk memverifikasi
 * kode; tidak pernah ditampilkan sebagai data pasar.
 */
export interface TestResult {
  name: string;
  pass: boolean;
  detail: string;
}

function synthBars(n: number, seed: number, drift = 0): BarSeries {
  const R = rng(seed);
  let p = 100;
  const t: number[] = [];
  const o: number[] = [];
  const h: number[] = [];
  const l: number[] = [];
  const c: number[] = [];
  for (let i = 0; i < n; i++) {
    const op = p;
    p *= Math.exp(drift + 0.02 * R.gauss());
    t.push(i * 86_400_000);
    o.push(op);
    c.push(p);
    h.push(Math.max(op, p) * 1.005);
    l.push(Math.min(op, p) * 0.995);
  }
  return { t, o, h, l, c, qv: c.map(() => 1e8), tqv: c.map(() => 5e7), prov: { source: "uji", symbol: "SIM", interval: "1d", first: 0, last: 0, bars: n, gaps: 0, fetchedAt: 0, kind: "historis-lengkap" } };
}

export function runSelfTests(): TestResult[] {
  const out: TestResult[] = [];
  const add = (name: string, pass: boolean, detail: string) => out.push({ name, pass, detail });

  add("Φ(1,96) = 0,9750021", Math.abs(normCdf(1.96) - 0.9750021) < 1e-6, `${normCdf(1.96).toFixed(7)}`);
  add("Φ⁻¹(0,975) = 1,959964", Math.abs(normInv(0.975) - 1.959964) < 1e-5, `${normInv(0.975).toFixed(6)}`);

  const R = rng(11);
  const x = Array.from({ length: 500 }, () => R.gauss());
  const y = x.map((v) => 2 + 3 * v + 0.5 * R.gauss());
  const fit = ols(y, [x], true);
  add("OLS memulihkan α=2, β=3", Math.abs(fit.beta[0] - 2) < 0.1 && Math.abs(fit.beta[1] - 3) < 0.1, `α=${fit.beta[0].toFixed(3)} β=${fit.beta[1].toFixed(3)}`);

  const walk = (n: number) => {
    let p = 0;
    return Array.from({ length: n }, () => (p += R.gauss()));
  };
  const X = walk(800);
  let u = 0;
  const Y = X.map((v) => 2 + 1.5 * v + (u = 0.9 * u + R.gauss()));
  const eg = engleGranger(Y, X);
  add("Engle–Granger mendeteksi kointegrasi", eg.cointegrated && Math.abs(eg.beta - 1.5) < 0.2, `τ=${eg.adf.tau.toFixed(2)} (krit 5% ${eg.adf.crit.p5.toFixed(2)}), β=${eg.beta.toFixed(3)} (benar 1,5)`);
  const jo = johansen(Y, X, 1);
  add("Johansen: rank 1 & hedge ratio ≈ 1,5", jo.rank === 1 && Math.abs(jo.hedgeRatio - 1.5) < 0.25, `trace=${jo.traceStat[0].toFixed(1)} (krit 95% ${jo.traceCrit[0][1]}), hedge=${jo.hedgeRatio.toFixed(3)}`);
  const ou = fitOU(eg.spread);
  add("OU: half-life ≈ 6,6 hari (φ=0,9)", ou.meanReverting && Math.abs(ou.halfLife - 6.58) < 2, `φ=${ou.phi.toFixed(3)}, half-life=${ou.halfLife.toFixed(2)}`);
  let fp = 0;
  const N = 80;
  for (let k = 0; k < N; k++) if (engleGranger(walk(400), walk(400)).cointegrated) fp++;
  add("Engle–Granger: positif palsu pada random walk independen ≤ 15%", fp / N <= 0.15, `${((fp / N) * 100).toFixed(1)}% dari ${N} percobaan (nominal 5%)`);
  const rw = adf(walk(600));
  add("ADF tidak menolak unit root pada random walk", rw.reject === "tidak", `τ=${rw.tau.toFixed(2)}`);

  const o = 0.05;
  const al = 0.08;
  const be = 0.9;
  let h = o / (1 - al - be);
  const r: number[] = [0];
  for (let t = 0; t < 4000; t++) {
    const e = Math.sqrt(h) * R.gauss();
    r.push(e);
    h = o + al * e * e + be * h;
  }
  const g = fitGarch(r);
  add("GARCH(1,1) memulihkan α=0,08, β=0,90", Math.abs(g.alpha - 0.08) < 0.03 && Math.abs(g.beta - 0.9) < 0.04, `α=${g.alpha.toFixed(3)} β=${g.beta.toFixed(3)}`);

  const alt = [0, ...Array.from({ length: 400 }, (_, i) => (i % 2 === 0 ? 0.01 : -0.005))];
  const eq = equityCurve(alt);
  add("Max drawdown deret ±: kecil & valid", maxDrawdown(eq) > 0 && maxDrawdown(eq) < 0.01, `MDD=${(maxDrawdown(eq) * 100).toFixed(3)}%`);
  const rr = Array.from({ length: 2000 }, () => 0.0006 + 0.01 * R.gauss());
  const ev = evaluate([0, ...rr], 365);
  add("Metrik: Sharpe tahunan ≈ μ/σ·√365", Math.abs(ev.sharpe - (0.0006 / 0.01) * Math.sqrt(365)) < 1.2, `Sharpe=${ev.sharpe.toFixed(2)} (≈1,15); CI ${ev.sharpeCI[0].toFixed(2)}…${ev.sharpeCI[1].toFixed(2)}`);

  const d1 = deflatedSharpe(0.08, 1000, 0, 3, [0.01, 0.02, 0.03]);
  const d2 = deflatedSharpe(0.08, 1000, 0, 3, Array.from({ length: 100 }, (_, i) => (i % 10) * 0.012));
  add("DSR turun saat jumlah percobaan naik", (d1.dsr ?? 0) > (d2.dsr ?? 1), `N=3: ${(d1.dsr ?? 0).toFixed(3)} > N=100: ${(d2.dsr ?? 0).toFixed(3)}`);

  const m1 = monteCarlo([0, ...rr.slice(0, 500)], 365, 100, 5);
  const m2 = monteCarlo([0, ...rr.slice(0, 500)], 365, 100, 5);
  add("Monte Carlo deterministik (seed tetap)", m1.cagr.p50 === m2.cagr.p50, `median CAGR ${(m1.cagr.p50 * 100).toFixed(1)}%`);

  const bars = synthBars(600, 3);
  const A = prepAsset("SIM", bars, null);
  const tgt = A.lr.map((_, i) => (i >= 10 ? 1 : 0));
  const leg = buildLeg({ o: bars.o, h: bars.h, l: bars.l, c: bars.c }, tgt, null, 0);
  const res = runPortfolio([leg], { feeBps: 0, slipBps: 0 });
  const e1 = res.r.slice(11).reduce((a, v) => a * (1 + v), 1);
  const bh = bars.c[bars.c.length - 1] / bars.o[11];
  add("Mesin: posisi long konstan = buy&hold (tanpa biaya)", Math.abs(e1 / bh - 1) < 1e-9, `${e1.toFixed(6)} vs ${bh.toFixed(6)}`);
  const withCost = runPortfolio([leg], { feeBps: 10, slipBps: 0 });
  const totalCost = withCost.costs.reduce((a, b) => a + b, 0);
  add("Mesin: biaya = fee × turnover (1 masuk)", Math.abs(totalCost - 0.001) < 1e-9, `${totalCost.toFixed(6)} (harapan 0,001)`);

  // tanpa look-ahead: potong data, target harus identik
  const cut = (s: BarSeries, n: number): BarSeries => ({ ...s, t: s.t.slice(0, n), o: s.o.slice(0, n), h: s.h.slice(0, n), l: s.l.slice(0, n), c: s.c.slice(0, n), qv: s.qv.slice(0, n), tqv: s.tqv!.slice(0, n) });
  const prm = { L: 60, vt: 0.3, stop: 0.1, longOnly: false, regime: true };
  const full = buildTsmom(prepAsset("SIM", bars, null), prm, { feeBps: 5, slipBps: 2 }).target[0];
  const part = buildTsmom(prepAsset("SIM", cut(bars, 400), null), prm, { feeBps: 5, slipBps: 2 }).target[0];
  add("Tanpa look-ahead: memotong data masa depan tidak mengubah sinyal masa lalu", part.slice(0, 399).every((v, i) => Math.abs(v - full[i]) < 1e-12), "TSMOM, 400 dari 600 bar");

  const cands: Candidate[] = [{ id: "a", params: {}, r: new Array(1000).fill(0.001), pos: new Array(1000).fill(1) }];
  const wf = walkForward(cands, 1000, { minTrain: 300, test: 100, purge: 40, anchored: true });
  add("Walk-forward: celah purge dipatuhi", wf.folds.every((f) => f.testStart - f.trainEnd === 40) && wf.folds.length > 3, `${wf.folds.length} fold, celah ${wf.folds[0] ? wf.folds[0].testStart - wf.folds[0].trainEnd : 0} bar`);
  return out;
}
