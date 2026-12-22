import { analyzeQuarters, LINES, parseTimeseries, type QRow } from "@/lib/stocks/quarterly";
import { officialQuarterly } from "./idxFs";
import { rGet, rSetEx } from "./redis";

const TTL = 20 * 3600;
const template = () => process.env.YAHOO_TS_URL || "https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/{sym}?symbol={sym}&type={types}&merge=false&period1={p1}&period2={p2}";

/** Laporan kuartalan satu emiten dari Yahoo (gratis, tidak resmi). Disimpan 20 jam dan dipakai bersama semua pengguna. */
export async function loadQuarterly(code: string): Promise<{ rows: QRow[]; at: number; source: string } | null> {
  const official = await officialQuarterly(code).catch(() => null); if (official && official.rows.length >= 4) return official;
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
export const quarterlyAnalysis = (rows: QRow[]) => analyzeQuarters(rows);
