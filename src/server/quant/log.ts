import { rGet, rSet } from "@/server/redis";
import { summarize, upsertLog, withDeltas, type LogRecord, type LogView } from "@/lib/quantLog";
import type { QuantReport } from "./report";

const KEY = "aqta:quant:log:v1";

async function read(): Promise<LogRecord[]> {
  try { const s = await rGet(KEY); const j = s ? JSON.parse(s) : []; return Array.isArray(j) ? j : []; } catch { return []; }
}

/** Catat hasil backtest yang baru dihitung. Gagal menyimpan tidak boleh menggagalkan laporan. Hasil dari cache (stale) tidak dicatat. */
export async function logReport(r: QuantReport): Promise<void> {
  if (r.stale) return;
  try { await rSet(KEY, JSON.stringify(upsertLog(await read(), summarize(r)))); } catch { /* abaikan */ }
}

export async function loadLog(filter: { strategy?: string; coin?: string } = {}, limit = 60): Promise<LogView[]> {
  const all = await read();
  const view = withDeltas(all).filter((x) => (!filter.strategy || x.strategy === filter.strategy) && (!filter.coin || x.coin === filter.coin));
  return view.slice(0, limit);
}
