import type { Bars } from "./quant";

/**
 * Tekanan beli/jual dari harga dan volume harian (OBV, A/D, CMF, MFI). Murni dan deterministik.
 * Ini PERKIRAAN dari bar harian, bukan data investor asing atau broker.
 */
export interface MoneyFlow {
  /** Chaikin Money Flow 20 hari, −1…+1 */
  cmf20: number | null;
  /** Money Flow Index 14 hari, 0…100 */
  mfi14: number | null;
  /** Kemiringan OBV 20 hari relatif terhadap rata-rata volume (positif = akumulasi) */
  obvSlope20: number | null;
  /** Kemiringan garis A/D 20 hari relatif terhadap rata-rata volume */
  adSlope20: number | null;
  /** Selisih arah harga 20 hari dan OBV: "bullish" bila harga turun/datar tetapi OBV naik, "bearish" sebaliknya */
  divergence: "bullish" | "bearish" | null;
  /** Rasio volume hari naik terhadap hari turun, 20 hari terakhir */
  upDownVol20: number | null;
  verdict: "Akumulasi" | "Distribusi" | "Netral";
  why: string[];
}

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

export function computeMoneyFlow(b: Bars): MoneyFlow | null {
  const n = b.close.length;
  if (n < 40 || b.volume.length !== n || b.high.length !== n || b.low.length !== n) return null;
  const v = b.volume.map((x) => (Number.isFinite(x) && x > 0 ? x : 0));
  if (sum(v.slice(-20)) <= 0) return null;

  // Money flow multiplier per bar: ((C−L) − (H−C)) / (H−L)
  const mfm = b.close.map((c, i) => {
    const r = b.high[i] - b.low[i];
    return r > 0 ? (c - b.low[i] - (b.high[i] - c)) / r : 0;
  });
  const ad: number[] = [];
  let acc = 0;
  for (let i = 0; i < n; i++) { acc += mfm[i] * v[i]; ad.push(acc); }
  const obv: number[] = [0];
  for (let i = 1; i < n; i++) obv.push(obv[i - 1] + (b.close[i] > b.close[i - 1] ? v[i] : b.close[i] < b.close[i - 1] ? -v[i] : 0));

  const v20 = v.slice(-20);
  const avgV = sum(v20) / 20;
  const cmf20 = sum(mfm.slice(-20).map((m, i) => m * v20[i])) / sum(v20);
  const slope = (s: number[]) => (s[n - 1] - s[n - 21]) / 20 / avgV;

  // MFI 14
  const tp = b.close.map((c, i) => (c + b.high[i] + b.low[i]) / 3);
  let pos = 0, neg = 0;
  for (let i = n - 14; i < n; i++) {
    const f = tp[i] * v[i];
    if (tp[i] > tp[i - 1]) pos += f; else if (tp[i] < tp[i - 1]) neg += f;
  }
  const mfi14 = pos + neg > 0 ? (neg === 0 ? 100 : 100 - 100 / (1 + pos / neg)) : null;

  let up = 0, down = 0;
  for (let i = n - 20; i < n; i++) { if (b.close[i] > b.close[i - 1]) up += v[i]; else if (b.close[i] < b.close[i - 1]) down += v[i]; }

  const obvS = slope(obv);
  const adS = slope(ad);
  const px = b.close[n - 1] / b.close[n - 21] - 1;
  const divergence = px <= 0.01 && obvS > 0.05 ? "bullish" : px >= -0.01 && obvS < -0.05 ? "bearish" : null;

  let score = 0;
  const why: string[] = [];
  if (cmf20 > 0.1) { score++; why.push(`CMF 20 hari ${cmf20.toFixed(2)}: penutupan cenderung di bagian atas rentang harian`); }
  else if (cmf20 < -0.1) { score--; why.push(`CMF 20 hari ${cmf20.toFixed(2)}: penutupan cenderung di bagian bawah rentang harian`); }
  if (obvS > 0.05) { score++; why.push("OBV naik: volume hari naik lebih besar dari hari turun"); }
  else if (obvS < -0.05) { score--; why.push("OBV turun: volume hari turun lebih besar dari hari naik"); }
  if (mfi14 != null && mfi14 > 60) { score++; why.push(`MFI ${mfi14.toFixed(0)}: aliran dana ke atas`); }
  else if (mfi14 != null && mfi14 < 40) { score--; why.push(`MFI ${mfi14.toFixed(0)}: aliran dana ke bawah`); }
  if (divergence === "bullish") why.push("Divergensi bullish: harga turun/datar tetapi OBV naik");
  if (divergence === "bearish") why.push("Divergensi bearish: harga naik/datar tetapi OBV turun");

  const fin = (x: number) => (Number.isFinite(x) ? x : null);
  return {
    cmf20: fin(cmf20), mfi14, obvSlope20: fin(obvS), adSlope20: fin(adS), divergence,
    upDownVol20: down > 0 ? up / down : null,
    verdict: score >= 2 ? "Akumulasi" : score <= -2 ? "Distribusi" : "Netral",
    why,
  };
}
