import { rGet, rSetEx } from "@/server/redis";
import { breakerOpen, tripBreaker } from "@/server/breaker";

/** Cache memori per proses: menahan panggilan ke API gratis agar tidak kena rate limit. */
export const STORE_MAX = 800;
/** Map dengan batas: bila penuh, entri yang paling lama ditulis dibuang. Tanpa ini, pencarian/alamat yang beragam menumpuk di instance yang hangat. */
export class BoundedMap<V> extends Map<string, V> {
  private readonly max: number;
  constructor(max: number) { super(); this.max = max; }
  override set(key: string, value: V): this {
    if (super.has(key)) super.delete(key); // tulis ulang = jadi yang terbaru
    super.set(key, value);
    while (this.size > this.max) {
      const oldest = this.keys().next().value;
      if (oldest === undefined) break;
      super.delete(oldest);
    }
    return this;
  }
}
const store = new BoundedMap<{ at: number; value: unknown }>(STORE_MAX);

export interface Cached<T> {
  value: T;
  at: number;
  /** true bila sumber gagal dan yang dikirim adalah data lama */
  stale: boolean;
}

const inflight = new Map<string, Promise<unknown>>();

/**
 * Salinan "terakhir yang berhasil" disimpan di Redis (dipakai bersama semua instance server).
 * Bila sumber gratis menolak (429/timeout) dan memori instance kosong, pelanggan tetap melihat data terakhir yang valid, bukan galat.
 */
const LG = (k: string) => `aqta:lg:v1:${k}`;
const LG_TTL = 3 * 24 * 3600;
const LG_MAX = 900_000;
const lgWritten = new BoundedMap<number>(2000);

function saveLastGood(key: string, at: number, value: unknown, ttlMs = 120_000) {
  if (Date.now() - (lgWritten.get(key) ?? 0) < Math.min(120_000, Math.max(30_000, ttlMs))) return;
  lgWritten.set(key, Date.now());
  try {
    const body = JSON.stringify({ at, value });
    if (body.length > LG_MAX) return;
    void rSetEx(LG(key), body, LG_TTL).catch(() => {});
  } catch { /* abaikan */ }
}

async function loadLastGood<T>(key: string): Promise<{ at: number; value: T } | null> {
  try {
    const raw = await rGet(LG(key));
    if (!raw) return null;
    const p = JSON.parse(raw) as { at: number; value: T };
    return typeof p?.at === "number" && p.value != null ? p : null;
  } catch { return null; }
}

/** Baca salinan bersama di Redis (hasil penyegar terjadwal) bila umurnya belum lewat batas; null bila tidak ada atau terlalu lama. */
export async function peekFresh<T>(key: string, maxAgeMs: number): Promise<{ value: T; at: number } | null> {
  const lg = await loadLastGood<T>(key);
  return lg && Date.now() - lg.at < maxAgeMs ? lg : null;
}

export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<Cached<T>> {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return { value: hit.value as T, at: hit.at, stale: false };
  // Instance baru (dingin) memakai salinan bersama di Redis bila masih segar, alih-alih ikut menggedor sumber gratis.
  if (!inflight.has(key)) {
    const shared = await loadLastGood<T>(key);
    if (shared && Date.now() - shared.at < ttlMs) {
      store.set(key, { at: shared.at, value: shared.value });
      return { value: shared.value, at: shared.at, stale: false };
    }
  }
  try {
    // Permintaan bersamaan untuk kunci yang sama berbagi satu pemuatan (hemat kuota API gratis).
    let pending = inflight.get(key) as Promise<T> | undefined;
    if (!pending) {
      pending = load().finally(() => inflight.delete(key));
      inflight.set(key, pending);
    }
    const value = await pending;
    const fresh = store.get(key);
    if (fresh && fresh.value === value) return { value, at: fresh.at, stale: false };
    const at = Date.now();
    store.set(key, { at, value });
    saveLastGood(key, at, value, ttlMs);
    return { value, at, stale: false };
  } catch (error) {
    if (hit) return { value: hit.value as T, at: hit.at, stale: true };
    const lg = await loadLastGood<T>(key);
    if (lg) {
      store.set(key, { at: lg.at, value: lg.value });
      return { value: lg.value, at: lg.at, stale: true };
    }
    throw error;
  }
}

/** Simpan nilai langsung (memori + Redis), dipakai penyegar terjadwal. */
export async function put<T>(key: string, value: T): Promise<number> {
  const at = Date.now();
  store.set(key, { at, value });
  lgWritten.delete(key);
  const body = JSON.stringify({ at, value });
  if (body.length <= LG_MAX) await rSetEx(LG(key), body, LG_TTL);
  return at;
}

/** Baca nilai tersimpan tanpa memuat ulang: memori dulu, lalu salinan terakhir di Redis. */
export async function peek<T>(key: string): Promise<{ value: T; at: number } | null> {
  const hit = store.get(key);
  if (hit) return { value: hit.value as T, at: hit.at };
  return loadLastGood<T>(key);
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** GET JSON. Percobaan ulang singkat untuk 429/5xx/jaringan (hormati Retry-After, maks 2,5 detik). */
export async function getJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  let last: Error = new Error("gagal");
  const host = new URL(url).host;
  if (await breakerOpen(host)) throw new Error(`${host} menjawab 429 (istirahat sementara)`);
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, {
        ...init,
        headers: { accept: "application/json", ...init.headers },
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      });
      if (res.ok) return (await res.json()) as T;
      last = new Error(`${host} menjawab ${res.status}`);
      if (res.status === 429) {
        const ra429 = Number(res.headers.get("retry-after"));
        tripBreaker(host, Number.isFinite(ra429) && ra429 > 0 ? ra429 : 60);
        throw last;
      }
      if (res.status !== 429 && res.status < 500) throw last;
      const ra = Number(res.headers.get("retry-after"));
      await wait(Math.min(2500, (Number.isFinite(ra) && ra > 0 ? ra * 1000 : 600 * (i + 1)) + Math.random() * 250));
    } catch (e) {
      if (e === last) { if (!/menjawab 5\d\d/.test(last.message)) throw last; }
      else { last = e instanceof Error ? e : last; await wait(400 * (i + 1)); }
    }
  }
  throw last;
}

/** Hasil satu sumber dari Promise.allSettled, atau null bila gagal. */
export function settled<T>(result: PromiseSettledResult<T>): T | null {
  return result.status === "fulfilled" ? result.value : null;
}

export function failure(error: unknown): Response {
  const message = error instanceof Error ? error.message : "sumber data gagal dihubungi";
  return Response.json({ error: message }, { status: 502, headers: { "cache-control": "no-store" } });
}

/**
 * Data yang sama untuk semua pengguna dan diisi penjadwal: utamakan salinan di Redis selama umurnya < maxAge (default 20 menit),
 * sehingga jalur pengguna tidak menghubungi sumber gratis sama sekali. Bila penjadwal tertinggal, jatuh ke `cached` biasa.
 */
export async function snapshot<T>(key: string, ttlMs: number, load: () => Promise<T>, maxAgeMs = 20 * 60_000): Promise<Cached<T>> {
  const s = await peek<T>(key).catch(() => null);
  if (s && Date.now() - s.at < maxAgeMs) return { value: s.value, at: s.at, stale: false };
  return cached(key, ttlMs, load);
}
