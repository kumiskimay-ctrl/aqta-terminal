import { compact, todayReady, weekdaysBack } from "@/lib/stocks/flowAuto";
import { idxDiag, idxFetch } from "./idxFetch";
import { loadIdxIngest, sanitize, saveIdxIngest } from "./idxIngest";
import { rGet, rSetEx } from "./redis";

const REFERER = "https://www.idx.co.id/id/data-pasar/ringkasan-perdagangan/ringkasan-saham/";
const BASE = "https://www.idx.co.id/primary/TradingSummary";
const LOCK = "aqta:ingest:idx:lock:v1";
const pick = (o: Record<string, unknown>, ...keys: string[]) => { for (const k of keys) if (o[k] != null) return o[k]; return undefined; };

async function getRows(path: string, date: string): Promise<Record<string, unknown>[]> {
  const res = await idxFetch(`${BASE}/${path}?length=9999&start=0&date=${compact(date)}`, "application/json, text/plain, */*", 20_000, REFERER);
  if (!res.ok) throw new Error(`${path} ${date} menjawab ${res.status}${idxDiag() ? ` [${idxDiag()}]` : ""}`);
  let body: unknown;
  try { body = await res.json(); } catch { throw new Error(`${path} ${date} bukan JSON (kemungkinan halaman penghalang Cloudflare)`); }
  const data = (body as { data?: unknown })?.data ?? body;
  return Array.isArray(data) ? data.filter((r): r is Record<string, unknown> => !!r && typeof r === "object") : [];
}

/** Bentuk data sesuai yang diterima sanitize(). Nama kolom IDX dibaca toleran terhadap variasi. */
export function toIngest(date: string, brokerRows: Record<string, unknown>[], stockRows: Record<string, unknown>[]) {
  return {
    date,
    brokers: brokerRows.map((r) => {
      const id = String(pick(r, "IDFirm", "FirmId", "BrokerCode", "Code") ?? "").toUpperCase();
      return { id, name: String(pick(r, "FirmName", "Name", "BrokerName") ?? id), value: pick(r, "Value", "TotalValue"), volume: pick(r, "Volume", "TotalVolume"), freq: pick(r, "Frequency", "Freq") };
    }),
    foreign: stockRows.map((r) => ({ code: String(pick(r, "StockCode", "Code") ?? "").toUpperCase(), buy: pick(r, "ForeignBuy"), sell: pick(r, "ForeignSell"), value: pick(r, "Value"), volume: pick(r, "Volume"), close: pick(r, "Close", "ClosePrice") })),
  };
}

export type SmartStatus = { ok: boolean; date?: string; brokers?: number; foreign?: number; error?: string; skipped?: string };

/** Ambil hari bursa terbaru yang sudah terbit (maks 5 hari mundur untuk melewati libur). Idempoten dan tidak memakai LLM. */
export async function ensureSmartMoney(o: { force?: boolean; now?: number } = {}): Promise<SmartStatus> {
  const now = o.now ?? Date.now();
  const cur = await loadIdxIngest();
  const dates = weekdaysBack(now, 8, todayReady(now)).slice(0, 5);
  if (!o.force && cur && dates.length && cur.date >= dates[0]) return { ok: true, skipped: "sudah terbaru", date: cur.date };
  if (!o.force && (await rGet(LOCK).catch(() => null))) return { ok: true, skipped: "sedang diambil" };
  await rSetEx(LOCK, "1", 60).catch(() => undefined);
  let err: string | undefined;
  for (const d of dates) {
    if (cur && cur.date >= d) return { ok: true, skipped: "sudah terbaru", date: cur.date };
    try {
      const [b, s] = await Promise.all([getRows("GetBrokerSummary", d).catch((e: Error) => { err ??= e.message; return []; }), getRows("GetStockSummary", d).catch((e: Error) => { err ??= e.message; return []; })]);
      const clean = sanitize(toIngest(d, b, s), now);
      if (!clean) continue; // libur atau belum terbit: coba tanggal sebelumnya
      await saveIdxIngest(clean);
      return { ok: true, date: d, brokers: clean.brokers.length, foreign: clean.foreign.length };
    } catch (e) { err ??= e instanceof Error ? e.message : "gagal"; }
  }
  return { ok: false, error: err ?? "tidak ada hari bursa dengan data" };
}
