/**
 * Klien Redis tunggal untuk fitur akun: Upstash REST bila UPSTASH_* terisi, atau memori proses (lokal/dev).
 * Hanya perintah yang dipakai aplikasi ini.
 */
type Cmd = (string | number)[];

const mem = new Map<string, string>();
const memSets = new Map<string, Set<string>>();
const memTtl = new Map<string, number>();

export const redisKind = (): "upstash" | "memory" => (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN ? "upstash" : "memory");

async function remote<T>(command: Cmd): Promise<T> {
  const res = await fetch(process.env.UPSTASH_REDIS_REST_URL!, {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify(command),
    cache: "no-store",
    signal: AbortSignal.timeout(4_000),
  });
  if (!res.ok) throw new Error(`Redis menjawab ${res.status}`);
  const body = (await res.json()) as { result?: T; error?: string };
  if (body.error) throw new Error(body.error);
  return body.result as T;
}

function alive(key: string): boolean {
  const t = memTtl.get(key);
  if (t && t < Date.now()) {
    mem.delete(key);
    memTtl.delete(key);
    return false;
  }
  return true;
}

export async function rGet(key: string): Promise<string | null> {
  if (redisKind() === "upstash") return remote<string | null>(["GET", key]);
  return alive(key) ? (mem.get(key) ?? null) : null;
}
export async function rSet(key: string, value: string): Promise<void> {
  if (redisKind() === "upstash") await remote(["SET", key, value]);
  else mem.set(key, value);
}
export async function rDel(key: string): Promise<void> {
  if (redisKind() === "upstash") await remote(["DEL", key]);
  else mem.delete(key);
}
export async function rSadd(key: string, member: string): Promise<void> {
  if (redisKind() === "upstash") await remote(["SADD", key, member]);
  else memSets.set(key, (memSets.get(key) ?? new Set()).add(member));
}
export async function rSrem(key: string, member: string): Promise<void> {
  if (redisKind() === "upstash") await remote(["SREM", key, member]);
  else memSets.get(key)?.delete(member);
}
export async function rSmembers(key: string): Promise<string[]> {
  if (redisKind() === "upstash") return (await remote<string[]>(["SMEMBERS", key])) ?? [];
  return [...(memSets.get(key) ?? [])];
}
export async function rMget(keys: string[]): Promise<(string | null)[]> {
  if (!keys.length) return [];
  if (redisKind() === "upstash") return remote<(string | null)[]>(["MGET", ...keys]);
  return keys.map((k) => (alive(k) ? (mem.get(k) ?? null) : null));
}
/** Hitung permintaan dalam jendela tetap. Kembalikan jumlah setelah penambahan. */
export async function rIncrWindow(key: string, windowSec: number): Promise<number> {
  if (redisKind() === "upstash") {
    const n = await remote<number>(["INCR", key]);
    if (n === 1) await remote(["EXPIRE", key, windowSec]);
    return n;
  }
  alive(key);
  const n = Number(mem.get(key) ?? 0) + 1;
  mem.set(key, String(n));
  if (n === 1) memTtl.set(key, Date.now() + windowSec * 1000);
  return n;
}
/** Simpan nilai dengan masa berlaku (detik). */
export async function rSetEx(key: string, value: string, ttlSec: number): Promise<void> {
  if (redisKind() === "upstash") await remote(["SET", key, value, "EX", ttlSec]);
  else {
    mem.set(key, value);
    memTtl.set(key, Date.now() + ttlSec * 1000);
  }
}
/** Tambah penghitung sebesar `by` dan perbarui masa berlakunya. */
export async function rIncrBy(key: string, by: number, ttlSec: number): Promise<number> {
  if (redisKind() === "upstash") {
    const n = await remote<number>(["INCRBY", key, by]);
    await remote(["EXPIRE", key, ttlSec]);
    return n;
  }
  alive(key);
  const n = Number(mem.get(key) ?? 0) + by;
  mem.set(key, String(n));
  memTtl.set(key, Date.now() + ttlSec * 1000);
  return n;
}

/** Tambah anggota ke set dan pastikan set kedaluwarsa (detik) agar riwayat tidak menumpuk selamanya. */
export async function rSaddEx(key: string, member: string, ttlSec: number): Promise<void> {
  if (redisKind() === "upstash") {
    await remote(["SADD", key, member]);
    await remote(["EXPIRE", key, ttlSec]);
    return;
  }
  await rSadd(key, member);
}
