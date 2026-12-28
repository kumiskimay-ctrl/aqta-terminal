/** Harga keluar saat stop kena: bila candle dibuka melewati stop (gap), isi di harga buka, bukan di harga stop. */
export function stopFillPrice(side: 1 | -1, stop: number, open: number): number {
  return side === 1 ? Math.min(stop, open) : Math.max(stop, open);
}
