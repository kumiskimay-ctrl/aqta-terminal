import { rGet, rSet } from "./redis";

/**
 * Data bursa yang tidak bisa diambil dari server cloud (idx.co.id memakai Cloudflare) dikirim oleh kolektor
 * yang berjalan di komputer pemilik. Satu kali kirim melayani semua pengguna; pengguna tidak mengimpor apa pun.
 */
export type BrokerRow = { id: string; name: string; value: number; volume: number; freq: number };
export type ForeignRow = { code: string; buy: number; sell: number; value: number; volume: number; close: number | null };
export type IdxIngest = { date: string; receivedAt: number; brokers: BrokerRow[]; foreign: ForeignRow[] };

const KEY = "aqta:ingest:idx:latest:v1";
const num = (v: unknown): number | null => { const n = typeof v === "string" ? Number(v.replace(/,/g, "")) : v; return typeof n === "number" && Number.isFinite(n) ? n : null; };

/** Validasi ketat: baris rusak dibuang, bukan ditebak. */
export function sanitize(input: unknown, now = Date.now()): IdxIngest | null {
  if (!input || typeof input !== "object") return null;
  const o = input as { date?: unknown; brokers?: unknown; foreign?: unknown };
  if (typeof o.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(o.date)) return null;
  const brokers: BrokerRow[] = [];
  for (const b of Array.isArray(o.brokers) ? o.brokers.slice(0, 400) : []) {
    const r = b as Record<string, unknown>;
    const value = num(r.value), volume = num(r.volume), freq = num(r.freq);
    if (typeof r.id !== "string" || !/^[A-Z]{2}$/.test(r.id) || value == null || volume == null) continue;
    brokers.push({ id: r.id, name: typeof r.name === "string" ? r.name.slice(0, 80) : r.id, value, volume, freq: freq ?? 0 });
  }
  const foreign: ForeignRow[] = [];
  for (const f of Array.isArray(o.foreign) ? o.foreign.slice(0, 1200) : []) {
    const r = f as Record<string, unknown>;
    const buy = num(r.buy), sell = num(r.sell), value = num(r.value), volume = num(r.volume);
    if (typeof r.code !== "string" || !/^[A-Z]{4}$/.test(r.code) || buy == null || sell == null || volume == null) continue;
    foreign.push({ code: r.code, buy, sell, value: value ?? 0, volume, close: num(r.close) });
  }
  if (!brokers.length && !foreign.length) return null;
  return { date: o.date, receivedAt: now, brokers, foreign };
}

export async function saveIdxIngest(d: IdxIngest): Promise<void> {
  const cur = await loadIdxIngest();
  if (cur && cur.date > d.date) return; // jangan menimpa data yang lebih baru
  await rSet(KEY, JSON.stringify(d));
}

export async function loadIdxIngest(): Promise<IdxIngest | null> {
  const raw = await rGet(KEY);
  if (!raw) return null;
  try { return JSON.parse(raw) as IdxIngest; } catch { return null; }
}
