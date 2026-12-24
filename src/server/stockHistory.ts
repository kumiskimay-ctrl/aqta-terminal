import { cached } from "./cache";
import { sinceClose } from "@/lib/stocks/sessionTtl";
import type { Bars } from "@/lib/stocks/quant";

/** Template URL; `{sym}` diganti simbol. Dapat diganti lewat YAHOO_CHART_URL (untuk pengujian atau sumber lain). */
const TEMPLATE = () => process.env.YAHOO_CHART_URL || "https://query1.finance.yahoo.com/v8/finance/chart/{sym}?range=2y&interval=1d&includePrePost=false";

/** Harga harian ±2 tahun dari Yahoo Finance (endpoint publik tidak resmi, tanpa kunci). Cache 6 jam. */
export async function loadBars(sym: string) {
  return cached(`bars:${sym}`, sinceClose(), async (): Promise<Bars> => {
    const res = await fetch(TEMPLATE().replace("{sym}", encodeURIComponent(sym)), {
      headers: { "user-agent": "Mozilla/5.0 (compatible; AQUANT-CORE/1.0)", accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) throw new Error(`sumber harga historis menjawab ${res.status}`);
    return parseChart(await res.json());
  });
}

export function parseChart(body: unknown): Bars {
  const r = (body as { chart?: { result?: { timestamp?: number[]; indicators?: { quote?: Record<string, (number | null)[]>[] } }[] } })?.chart?.result?.[0];
  const ts = r?.timestamp;
  const q = r?.indicators?.quote?.[0];
  if (!ts || !q?.close) throw new Error("Format data harga historis tidak dikenali.");
  const out: Bars = { t: [], close: [], high: [], low: [], volume: [] };
  ts.forEach((t, i) => {
    const c = q.close[i];
    const h = q.high?.[i];
    const l = q.low?.[i];
    if (typeof c !== "number" || !(c > 0) || typeof h !== "number" || typeof l !== "number") return; // lewati hari kosong
    out.t.push(t);
    out.close.push(c);
    out.high.push(h);
    out.low.push(l);
    out.volume.push(typeof q.volume?.[i] === "number" ? (q.volume[i] as number) : 0);
  });
  if (out.close.length < 2) throw new Error("Data harga historis kosong.");
  return out;
}
