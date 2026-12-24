import { rGet, rSetEx } from "@/server/redis";

/** Hasil berat yang dihitung sekali lalu disimpan lama di Redis (dipakai bersama semua pengguna dan semua instance). */
export const FROZEN_SECONDS = 30 * 24 * 3600;
const MAX_BYTES = 900_000; // batas permintaan Upstash gratis 1 MB

export async function frozen<T>(key: string, load: () => Promise<T>): Promise<{ value: T; at: number; fromStore: boolean }> {
  try {
    const hit = await rGet(key);
    if (hit) { const j = JSON.parse(hit) as { at: number; value: T }; if (j && typeof j.at === "number") return { value: j.value, at: j.at, fromStore: true }; }
  } catch { /* simpan ulang di bawah */ }
  const value = await load();
  const at = Date.now();
  try { const s = JSON.stringify({ at, value }); if (s.length <= MAX_BYTES) await rSetEx(key, s, FROZEN_SECONDS); } catch { /* tetap kembalikan hasil */ }
  return { value, at, fromStore: false };
}
