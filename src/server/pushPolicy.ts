/** Aturan anti-spam notifikasi: hanya yang besar dan janggal, dengan batas harian. */
export const DAILY_MAX = 5;
/** Lantai nominal: di bawah ini tidak dianggap besar, apa pun pengaturan pengguna. */
export const BIG_FLOOR_USD = 10_000_000;
export const WHALE_GAP = 60 * 60_000;
/** Tunggu sebentar setelah kejadian besar pertama terdeteksi agar yang terbesar di jendela itu yang terkirim. */
export const HOLD = 10 * 60_000;
export const BUZZ_GAP = 60 * 60_000;

export interface DayCount { d: string; whale: number; buzz: number }

/** Kunci hari menurut WIB (UTC+7) agar kuota ikut "hari" pengguna di Indonesia. */
export const dayKey = (now: number) => new Date(now + 7 * 3_600_000).toISOString().slice(0, 10);

export function todayCount(c: DayCount | undefined, now: number): DayCount {
  const d = dayKey(now);
  return c && c.d === d ? c : { d, whale: 0, buzz: 0 };
}

/** Persentil sederhana (0..1) dari daftar angka. */
export function quantile(xs: number[], q: number): number {
  if (!xs.length) return 0;
  const a = [...xs].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(q * a.length))];
}

/**
 * Ambang "besar dan janggal": minimal lantai nominal dan pengaturan pengguna,
 * dan bila data cukup (>=20 kejadian) juga harus masuk 5% terbesar kejadian terbaru.
 */
export function whaleThreshold(recentUsd: number[], userMin: number): number {
  const base = Math.max(BIG_FLOOR_USD, userMin);
  return recentUsd.length >= 20 ? Math.max(base, quantile(recentUsd, 0.95)) : base;
}

/** Berita penting: peretasan, listing, atau dibahas oleh minimal dua tokoh sekaligus. */
export function buzzImportant(b: { people: unknown[]; tags: string[] }): boolean {
  return b.tags.includes("Hack") || b.tags.includes("Listing") || b.people.length >= 2;
}
