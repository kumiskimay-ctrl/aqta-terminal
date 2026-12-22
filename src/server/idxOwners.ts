import { rGet, rMget, rSadd, rSet, rSetEx, rSmembers } from "./redis";

/** Pemegang saham di atas 5% per investor (KSEI via idx.co.id, harian). Dikirim browser admin; dibaca semua pengguna. */
export type Owner = { c: string; i: string; s: "L" | "A" | ""; d: string; sh: number; pct: number | null; psh: number | null; ppct: number | null };
export type OwnerSet = { date: string; at: number; rows: Owner[] };

const KEY = "aqta:own:latest:v1";
const DAY = (d: string) => `aqta:own:day:v1:${d}`;
const DATES = "aqta:own:dates:v1";
const TTL = 800 * 86_400;
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function sanitizeOwners(input: unknown, now = Date.now()): OwnerSet | null {
  const o = input as { date?: unknown; rows?: unknown } | null;
  if (!o || typeof o.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(o.date) || !Array.isArray(o.rows)) return null;
  const rows: Owner[] = [];
  for (const r of o.rows.slice(0, 8000)) {
    const x = r as Record<string, unknown>;
    const sh = num(x.sh);
    if (typeof x.c !== "string" || !/^[A-Z]{4}$/.test(x.c) || typeof x.i !== "string" || !x.i.trim() || sh == null) continue;
    rows.push({ c: x.c, i: x.i.trim().slice(0, 120), s: x.s === "L" || x.s === "A" ? x.s : "", d: typeof x.d === "string" ? x.d.slice(0, 40) : "", sh, pct: num(x.pct), psh: num(x.psh), ppct: num(x.ppct) });
  }
  return rows.length ? { date: o.date, at: now, rows } : null;
}

/** Arsip bertanggal (append-only per tanggal data): tiap tanggal disimpan sendiri sehingga perubahan kepemilikan bisa ditelusuri dari waktu ke waktu. */
export async function saveOwnersArchive(d: OwnerSet): Promise<void> {
  await rSetEx(DAY(d.date), JSON.stringify({ date: d.date, at: d.at, rows: d.rows.map((r) => [r.c, r.i, r.s, r.sh, r.pct]) }), TTL);
  await rSadd(DATES, d.date);
}
export async function ownerArchiveDates(): Promise<string[]> {
  return (await rSmembers(DATES).catch(() => [] as string[])).sort();
}
/** Riwayat satu saham: persen kepemilikan tiap pemegang >5% pada tiap tanggal arsip. */
export async function ownerHistory(code: string, max = 60): Promise<{ date: string; holders: { i: string; s: string; sh: number; pct: number | null }[] }[]> {
  const dates = (await ownerArchiveDates()).slice(-max);
  const raws = await rMget(dates.map(DAY));
  const out: { date: string; holders: { i: string; s: string; sh: number; pct: number | null }[] }[] = [];
  raws.forEach((raw, k) => {
    if (!raw) return;
    const j = JSON.parse(raw) as { rows: [string, string, string, number, number | null][] };
    out.push({ date: dates[k], holders: j.rows.filter((r) => r[0] === code).map((r) => ({ i: r[1], s: r[2], sh: r[3], pct: r[4] })) });
  });
  return out;
}

export async function saveOwners(d: OwnerSet): Promise<void> {
  await saveOwnersArchive(d);
  const cur = await loadOwners();
  if (cur && cur.date > d.date) return;
  await rSet(KEY, JSON.stringify(d));
}

export async function loadOwners(): Promise<OwnerSet | null> {
  const raw = await rGet(KEY);
  if (!raw) return null;
  try { return JSON.parse(raw) as OwnerSet; } catch { return null; }
}
