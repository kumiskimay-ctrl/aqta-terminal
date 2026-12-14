import { ewmaVol, logReturns, mean, sortedCopy, std } from "./math";
import { fitGarch, garchForecastVar } from "./garch";
import { varianceRatio } from "./stattests";
import type { BarSeries } from "./data";

/** Volatilitas, rezim, dan volatility targeting. GARCH(1,1) dipakai bila layak, jika tidak EWMA. */

export interface VolAnalysis {
  model: "GARCH(1,1)" | "EWMA(0,94)";
  garch: { alpha: number; beta: number; persistence: number; halfLifeDays: number; n: number; viable: boolean; note: string } | null;
  /** volatilitas tahunan hasil ramalan untuk horizon 1/5/10/30 hari */
  forecast: { d1: number; d5: number; d10: number; d30: number };
  realized: { v7: number; v30: number; v90: number };
  percentile: number;
  atrRatio: number;
  regime: "rendah" | "normal" | "tinggi" | "ekstrem";
  expansion: boolean;
  trend: { vr5: number; vr5z: number; vr10: number; vr10z: number; efficiency: number; label: "trending" | "mean-reverting" | "acak/campuran" };
  recommended: string[];
  avoid: string[];
  targeting: { targetVol: number; leverage: number }[];
}

const ANN = Math.sqrt(365);
function atrSeries(s: BarSeries, p: number): number[] {
  const tr = s.c.map((_, i) => (i ? Math.max(s.h[i] - s.l[i], Math.abs(s.h[i] - s.c[i - 1]), Math.abs(s.l[i] - s.c[i - 1])) : s.h[i] - s.l[i]));
  const out = new Array(tr.length).fill(NaN);
  for (let i = p; i < tr.length; i++) out[i] = mean(tr.slice(i - p + 1, i + 1));
  return out;
}

export function analyzeVol(s: BarSeries): VolAnalysis {
  const lr = logReturns(s.c);
  const rets = lr.slice(-1500);
  const g = fitGarch([0, ...rets.slice(1)]);
  const ew = ewmaVol(lr);
  const lastEw = ew[ew.length - 1];
  const f = (k: number) => {
    const v = g.viable ? garchForecastVar(g, k) / k : lastEw * lastEw;
    return Math.sqrt(v) * ANN;
  };
  const hist = g.viable ? g.h.slice(1).map(Math.sqrt) : ew.filter((x) => Number.isFinite(x));
  const cur = g.viable ? Math.sqrt(g.nextVar) : lastEw;
  const sorted = sortedCopy(hist);
  const pct = sorted.filter((x) => x <= cur).length / Math.max(1, sorted.length);
  const regime = pct < 0.25 ? "rendah" : pct < 0.75 ? "normal" : pct < 0.95 ? "tinggi" : "ekstrem";
  const a5 = atrSeries(s, 5);
  const a50 = atrSeries(s, 50);
  const atrRatio = a5[a5.length - 1] / a50[a50.length - 1];
  const r1 = lr.slice(-365).slice(1);
  const vr5 = varianceRatio(r1, 5);
  const vr10 = varianceRatio(r1, 10);
  const c = s.c;
  const n = c.length - 1;
  const net = Math.abs(c[n] - c[n - 30]);
  let path = 0;
  for (let i = n - 29; i <= n; i++) path += Math.abs(c[i] - c[i - 1]);
  const er = path > 0 ? net / path : 0;
  const label = vr5.z > 1.65 && er > 0.25 ? "trending" : vr5.z < -1.65 ? "mean-reverting" : "acak/campuran";
  const recommended: string[] = [];
  const avoid: string[] = [];
  if (regime === "ekstrem") {
    recommended.push("Kurangi ukuran posisi ≥50%", "Carry / market-neutral");
    avoid.push("Breakout dan momentum leverage tinggi");
  } else if (label === "trending") {
    recommended.push("Time-series momentum", "Momentum rotation");
    avoid.push("Mean-reversion pada spread tunggal");
  } else if (label === "mean-reverting") {
    recommended.push("Statistical arbitrage (pairs)", "Reversal dengan stop ketat");
    avoid.push("Momentum jangka panjang");
  } else recommended.push("Carry (funding)", "Ukuran kecil; tidak ada keunggulan arah yang jelas");
  if (atrRatio > 1.5) avoid.push("Entry kejar harga saat ATR melebar (rasio ATR5/ATR50 > 1,5)");
  return {
    model: g.viable ? "GARCH(1,1)" : "EWMA(0,94)",
    garch: { alpha: g.alpha, beta: g.beta, persistence: g.persistence, halfLifeDays: g.halfLife, n: g.n, viable: g.viable, note: g.note },
    forecast: { d1: f(1), d5: f(5), d10: f(10), d30: f(30) },
    realized: { v7: std(lr.slice(-7)) * ANN, v30: std(lr.slice(-30)) * ANN, v90: std(lr.slice(-90)) * ANN },
    percentile: pct,
    atrRatio,
    regime,
    expansion: atrRatio > 1.5,
    trend: { vr5: vr5.vr, vr5z: vr5.z, vr10: vr10.vr, vr10z: vr10.z, efficiency: er, label },
    recommended,
    avoid,
    targeting: [0.1, 0.2, 0.4].map((t) => ({ targetVol: t, leverage: Math.min(3, t / f(5)) })),
  };
}
