import { rGet, rMget, rSadd, rSetEx, rSmembers } from "./redis";
import type { SidBatch } from "@/lib/stocks/sid";

/** Jumlah SID per saham per bulan (Laporan Bulanan Registrasi Pemegang Efek). Dikirim browser admin; dibaca semua pengguna. */
const MONTH = (p: string) => `aqta:sid:m:v1:${p}`;
const MONTHS = "aqta:sid:months:v1";
const TTL = 800 * 86_400;

type Stored = { at: number; rows: Record<string, [number | null, number, number | null]> };

/** Gabungkan ke data bulan itu (upsert per kode), supaya kiriman bertahap dari browser tidak saling menimpa. */
export async function saveSid(b: SidBatch, now = Date.now()): Promise<{ period: string; saved: number; total: number }> {
  const raw = await rGet(MONTH(b.period));
  let cur: Stored = { at: now, rows: {} };
  try { if (raw) cur = JSON.parse(raw) as Stored; } catch { /* data rusak: mulai ulang */ }
  for (const r of b.rows) cur.rows[r.c] = [r.prev, r.cur, r.ff];
  cur.at = now;
  await rSetEx(MONTH(b.period), JSON.stringify(cur), TTL);
  await rSadd(MONTHS, b.period);
  return { period: b.period, saved: b.rows.length, total: Object.keys(cur.rows).length };
}

export interface SidPoint { month: string; sid: number; prev: number | null; ffPct: number | null }

/** Riwayat SID satu saham, urut dari bulan terlama. */
export async function sidHistory(code: string, max = 24): Promise<SidPoint[]> {
  const months = (await rSmembers(MONTHS).catch(() => [] as string[])).sort().slice(-max);
  const raws = await rMget(months.map(MONTH));
  const out: SidPoint[] = [];
  raws.forEach((raw, i) => {
    if (!raw) return;
    try {
      const r = (JSON.parse(raw) as Stored).rows[code];
      if (r) out.push({ month: months[i], prev: r[0], sid: r[1], ffPct: r[2] });
    } catch { /* lewati bulan rusak */ }
  });
  return out;
}
