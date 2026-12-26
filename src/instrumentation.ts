/**
 * Gagal-tertutup pada konfigurasi: di produksi Vercel, tanpa Redis Upstash server menolak jalan.
 * Tanpa itu daftar blokir, status bayar, kuota AI, dan cache bersama diam-diam menjadi per-instance dan hilang saat instance dibuang.
 * Pengembangan lokal dan Docker tetap boleh memakai memori (atau set ALLOW_MEMORY_STORE=1 dengan sadar).
 */
export function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const missing = ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "AUTH_SECRET"].filter((k) => !process.env[k]);
  if (!missing.length || process.env.ALLOW_MEMORY_STORE === "1") return;
  const msg = `Konfigurasi produksi tidak lengkap: ${missing.join(", ")} kosong.`;
  if (process.env.VERCEL_ENV === "production") throw new Error(msg);
  if (process.env.NODE_ENV === "production") console.error(`[PERINGATAN] ${msg}`);
}
