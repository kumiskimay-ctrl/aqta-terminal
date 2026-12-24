/**
 * Data saham cukup diperbarui sekali per hari bursa, sesudah penutupan.
 * Entri cache dianggap segar bila diambil setelah penutupan terakhir (Senin-Jumat 18.25 WIB = 11.25 UTC,
 * sedikit sebelum penjadwal 18.27). Hari libur nasional tidak dikenali: sumber dipanggil sekali dan hasilnya sama.
 */
const CUTOFF_UTC_MIN = 11 * 60 + 25;
const DAY = 86_400_000;

/** Waktu (ms epoch) penutupan terakhir yang sudah lewat. */
export function lastCloseMs(now: number = Date.now()): number {
  let day = Math.floor(now / DAY) * DAY;
  for (let i = 0; i < 8; i++, day -= DAY) {
    const dow = new Date(day).getUTCDay();
    if (dow === 0 || dow === 6) continue;
    const t = day + CUTOFF_UTC_MIN * 60_000;
    if (t <= now) return t;
  }
  return now;
}

/** Umur maksimum (ms) yang masih dianggap segar: entri harus diambil setelah penutupan terakhir. */
export const sinceClose = (now: number = Date.now()): number => Math.max(1, now - lastCloseMs(now));
