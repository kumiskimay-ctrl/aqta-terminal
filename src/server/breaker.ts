import { rGet, rSetEx } from "./redis";

/**
 * Pemutus arus per host sumber data. Setelah satu jawaban 429, host itu dibiarkan istirahat (default 60 detik)
 * di semua instance, supaya server tidak terus menggedor dan memperpanjang blokirnya.
 * Selama istirahat, pemanggil langsung gagal dan `cached()` memakai salinan terakhir yang valid.
 */
const openUntil = new Map<string, number>();
const checkedAt = new Map<string, number>();
const SYNC_MS = 10_000;
const k = (host: string) => `aqta:cb:v1:${host}`;

export async function breakerOpen(host: string, now = Date.now()): Promise<boolean> {
  if ((openUntil.get(host) ?? 0) > now) return true;
  if (now - (checkedAt.get(host) ?? 0) < SYNC_MS) return false;
  checkedAt.set(host, now);
  try {
    const raw = await rGet(k(host));
    const until = raw ? Number(raw) : 0;
    if (until > now) { openUntil.set(host, until); return true; }
  } catch { /* Redis gagal: andalkan status lokal */ }
  return false;
}

export function tripBreaker(host: string, seconds = 60, now = Date.now()): void {
  const s = Math.max(10, Math.min(300, Math.round(seconds)));
  const until = now + s * 1000;
  openUntil.set(host, Math.max(openUntil.get(host) ?? 0, until));
  void rSetEx(k(host), String(until), s).catch(() => {});
}

export function resetBreakers(): void { openUntil.clear(); checkedAt.clear(); }
