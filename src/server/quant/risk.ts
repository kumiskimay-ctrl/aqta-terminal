import { quantile, sortedCopy } from "./math";

/** Mesin risiko: semua fungsi murni, monoton, dan terbatas supaya perilakunya bisa diuji dan dijelaskan. */

/** Pengali ukuran agar volatilitas portofolio mendekati target (mis. 20% setahun); dibatasi [0.1, cap]. */
export function volTargetScale(forecastAnnVol: number, targetAnnVol = 0.2, cap = 1.5): number {
  if (!(forecastAnnVol > 0)) return 1;
  return Math.min(cap, Math.max(0.1, targetAnnVol / forecastAnnVol));
}

/**
 * Kontrol drawdown: ekuitas turun dari puncak → ukuran posisi dikurangi bertahap. Di bawah 5% penuh; linear ke 25% pada drawdown 20% ke atas.
 * Tujuannya memotong ekor kerugian saat strategi sedang tidak sinkron dengan pasar, bukan memprediksi pasar.
 */
export function drawdownScale(drawdown: number): number {
  const d = Math.abs(drawdown);
  if (d <= 0.05) return 1;
  if (d >= 0.2) return 0.25;
  return 1 - ((d - 0.05) / 0.15) * 0.75;
}

/** Pengali dari peluang rezim bergejolak (HMM): di bawah 0,3 penuh, turun linear ke 0,4 pada peluang 0,9 ke atas. */
export function stressScale(pStress: number): number {
  if (!(pStress > 0.3)) return 1;
  if (pStress >= 0.9) return 0.4;
  return 1 - ((pStress - 0.3) / 0.6) * 0.6;
}

/** Expected shortfall historis: rata-rata return di ekor terburuk (alpha, mis. 5%); dikembalikan sebagai angka negatif. */
export function expectedShortfall(returns: number[], alpha = 0.05): number | null {
  const x = returns.filter((v) => Number.isFinite(v));
  if (x.length < Math.ceil(2 / alpha)) return null;
  const s = sortedCopy(x);
  const cut = quantile(s, alpha);
  const tail = s.filter((v) => v <= cut);
  return tail.length ? tail.reduce((a, v) => a + v, 0) / tail.length : null;
}
