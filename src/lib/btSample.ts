/** Rentang kepercayaan 95% (Wilson) untuk win rate. Mengembalikan null bila tidak ada trade. */
export function wilson95(wins: number, n: number): [number, number] | null {
  if (!(n > 0) || wins < 0 || wins > n) return null;
  const z = 1.96, p = wins / n, z2 = z * z;
  const d = 1 + z2 / n;
  const c = (p + z2 / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

export const MIN_TRADES = 30;
export const smallSample = (n: number) => n < MIN_TRADES;

/** Keterangan di bawah angka win rate: jumlah trade, plus peringatan bila sampel kecil. */
export const sampleSub = (n: number): string => (n === 0 ? "belum ada trade" : `${n} trade${smallSample(n) ? " · sampel kecil, belum bermakna" : ""}`);
