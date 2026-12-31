import { cached } from "./cache";
import { sinceClose } from "@/lib/stocks/sessionTtl";

export type Tf = "15m" | "1H" | "1D" | "1W";
export const TFS: Tf[] = ["15m", "1H", "1D", "1W"];
export interface Ohlc { time: number; open: number; high: number; low: number; close: number; volume: number }

const SPEC: Record<Tf, { range: string; interval: string; ttl: number }> = {
  "15m": { range: "1mo", interval: "15m", ttl: 2 * 60_000 },
  "1H": { range: "3mo", interval: "60m", ttl: 5 * 60_000 },
  "1D": { range: "2y", interval: "1d", ttl: 30 * 60_000 },
  "1W": { range: "5y", interval: "1wk", ttl: 60 * 60_000 },
};
const TEMPLATE = () => process.env.YAHOO_OHLC_URL || "https://query1.finance.yahoo.com/v8/finance/chart/{sym}?range={range}&interval={interval}&includePrePost=false";

export function parseOhlc(body: unknown): Ohlc[] {
  const r = (body as { chart?: { result?: { timestamp?: number[]; indicators?: { quote?: Record<string, (number | null)[]>[] } }[] } })?.chart?.result?.[0];
  const ts = r?.timestamp;
  const q = r?.indicators?.quote?.[0];
  if (!ts || !q?.close || !q.open || !q.high || !q.low) throw new Error("Format data grafik tidak dikenali.");
  const out: Ohlc[] = [];
  ts.forEach((t, i) => {
    const [o, h, l, c] = [q.open[i], q.high[i], q.low[i], q.close[i]];
    if ([o, h, l, c].some((x) => typeof x !== "number" || !(x > 0))) return; // lewati bar kosong
    out.push({ time: t, open: o as number, high: h as number, low: l as number, close: c as number, volume: typeof q.volume?.[i] === "number" ? (q.volume[i] as number) : 0 });
  });
  if (out.length < 2) throw new Error("Data grafik kosong.");
  return out;
}

/** Candle OHLCV saham IDX dari Yahoo Finance (tidak resmi; intraday tertunda). */
export function loadOhlc(code: string, tf: Tf) {
  const s = SPEC[tf];
  return cached(`ohlc:${code}:${tf}`, sinceClose(), async () => {
    const url = TEMPLATE().replace("{sym}", encodeURIComponent(code === "IHSG" ? "^JKSE" : `${code}.JK`)).replace("{range}", s.range).replace("{interval}", s.interval);
    const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; AQUANT-CORE/1.0)", accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(12_000) });
    if (!res.ok) throw new Error(`sumber grafik menjawab ${res.status}`);
    return parseOhlc(await res.json());
  });
}
