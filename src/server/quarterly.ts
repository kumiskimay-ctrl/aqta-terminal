import { analyzeQuarters, LINES, parseTimeseries, type QRow } from "@/lib/stocks/quarterly";
import { officialQuarterly } from "./idxFs";
import { rGet, rSetEx } from "./redis";

const TTL = 20 * 3600;
const template = () => process.env.YAHOO_TS_URL || "https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/{sym}?symbol={sym}&type={types}&merge=false&period1={p1}&period2={p2}";

type Q = { rows: QRow[]; at: number; source: string };
const ENOUGH = 9; // cukup untuk membandingkan dengan kebiasaan emiten sendiri

/** Laporan kuartalan dari Yahoo (gratis, tidak resmi). Disimpan 20 jam dan dipakai bersama semua pengguna. */
async function yahooQuarterly(code: string): Promise<Q> {
  const key = `aqta:qtr:v1:${code}`; const hit = await rGet(key);
  if (hit) { try { return JSON.parse(hit); } catch { /* ambil ulang */ } }
  const now = Math.floor(Date.now() / 1000);
  const url = template().replace(/\{sym\}/g, encodeURIComponent(`${code}.JK`)).replace("{types}", LINES.map((l) => l[2]).join(",")).replace("{p1}", String(now - 4 * 365 * 86400)).replace("{p2}", String(now + 86400));
  const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; AQUANT-LABS/1.0)", accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(12_000) });
  if (!res.ok) throw new Error(`sumber laporan menjawab ${res.status}`);
  const rows = parseTimeseries(await res.json()).slice(0, 12);
  const out = { rows, at: Date.now(), source: "Yahoo Finance fundamentals (tidak resmi)" };
  if (rows.length) await rSetEx(key, JSON.stringify(out), TTL);
  return out;
}

/** Gabungkan per tanggal: angka resmi dipakai bila ada, kekurangannya diisi dari sumber kedua. */
export function mergeQuarters(primary: QRow[], extra: QRow[]): QRow[] {
  const by = new Map<string, QRow>();
  for (const r of extra) by.set(r.date, { date: r.date, v: { ...r.v } });
  for (const r of primary) by.set(r.date, { date: r.date, v: { ...(by.get(r.date)?.v ?? {}), ...r.v } });
  return [...by.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 16);
}

/** Laporan kuartalan satu emiten. Resmi IDX diutamakan; bila riwayatnya pendek, dilengkapi dari Yahoo supaya analisis punya cukup kuartal. */
export async function loadQuarterly(code: string): Promise<Q | null> {
  const official = await officialQuarterly(code).catch(() => null);
  if (official && official.rows.length >= ENOUGH) return official;
  const yahoo = await yahooQuarterly(code).catch(() => null);
  if (official && official.rows.length >= 4) {
    if (!yahoo || !yahoo.rows.length) return official;
    const rows = mergeQuarters(official.rows, yahoo.rows);
    return rows.length > official.rows.length ? { rows, at: Math.max(official.at, yahoo.at), source: "IDX resmi, dilengkapi Yahoo Finance (tidak resmi)" } : official;
  }
  if (yahoo) return yahoo;
  if (official) return official;
  throw new Error("laporan kuartalan tidak tersedia");
}
export const quarterlyAnalysis = (rows: QRow[]) => analyzeQuarters(rows);
