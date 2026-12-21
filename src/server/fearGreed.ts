import type { Point } from "@/lib/types";
import { getJson } from "./cache";

/**
 * Indeks Fear & Greed. Sumber utama: CMC Crypto Fear and Greed Index dari CoinMarketCap, supaya angkanya
 * sama dengan yang tampil di coinmarketcap.com. Urutan percobaan:
 *   1. API resmi dengan kunci (CMC_API_KEY, paket Basic gratis cukup)
 *   2. Endpoint keyless resmi CoinMarketCap
 *   3. alternative.me sebagai cadangan (metodenya BERBEDA, angkanya bisa selisih jauh dari CMC)
 */
const CMC = "https://pro-api.coinmarketcap.com";

export interface FearGreed {
  value: number;
  label: string;
  source: "CoinMarketCap" | "alternative.me";
}
export interface FearGreedHistory extends FearGreed {
  history: Point[];
}

async function cmcGet<T>(path: string): Promise<T> {
  const key = process.env.CMC_API_KEY;
  if (key) {
    try {
      return await getJson<T>(`${CMC}${path}`, { headers: { "X-CMC_PRO_API_KEY": key } });
    } catch {
      /* lanjut ke endpoint keyless */
    }
  }
  return getJson<T>(`${CMC}/public-api${path}`);
}

const title = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());
const num = (v: unknown): number | null => {
  const n = Number(v);
  return v != null && v !== "" && Number.isFinite(n) ? n : null;
};
/** Detik, milidetik, atau teks tanggal menjadi milidetik. */
const toMs = (v: unknown): number | null => {
  const n = num(v);
  if (n != null && n > 0) return n > 1e12 ? n : n * 1000;
  const d = Date.parse(String(v));
  return Number.isNaN(d) ? null : d;
};

interface CmcRow {
  value?: unknown;
  value_classification?: unknown;
  timestamp?: unknown;
  update_time?: unknown;
}

export async function fearGreedLatest(): Promise<FearGreed> {
  try {
    const r = await cmcGet<{ data?: CmcRow }>("/v3/fear-and-greed/latest");
    const value = num(r.data?.value);
    if (value != null) return { value: Math.round(value), label: title(String(r.data?.value_classification ?? "")), source: "CoinMarketCap" };
  } catch {
    /* cadangan di bawah */
  }
  const a = await getJson<{ data: { value: string; value_classification: string }[] }>("https://api.alternative.me/fng/?limit=1");
  return { value: Number(a.data[0].value), label: a.data[0].value_classification, source: "alternative.me" };
}

export async function fearGreedHistory(days = 30): Promise<FearGreedHistory> {
  try {
    const r = await cmcGet<{ data?: CmcRow[] }>(`/v3/fear-and-greed/historical?limit=${days}`);
    const history = (r.data ?? [])
      .map((x) => ({ t: toMs(x.timestamp), v: num(x.value), label: String(x.value_classification ?? "") }))
      .filter((x): x is { t: number; v: number; label: string } => x.t != null && x.v != null)
      .sort((a, b) => a.t - b.t);
    if (history.length) {
      const last = history[history.length - 1];
      // Nilai terbaru dari endpoint latest bila ada (diperbarui tiap 15 menit), jika tidak pakai titik terakhir historis.
      const now = await fearGreedLatest().catch(() => null);
      const cmcNow = now?.source === "CoinMarketCap" ? now : null;
      return {
        value: cmcNow?.value ?? Math.round(last.v),
        label: cmcNow?.label || title(last.label),
        source: "CoinMarketCap",
        history: history.map((x) => ({ t: x.t, v: Math.round(x.v) })),
      };
    }
  } catch {
    /* cadangan di bawah */
  }
  const a = await getJson<{ data: { value: string; value_classification: string; timestamp: string }[] }>(`https://api.alternative.me/fng/?limit=${days}`);
  return {
    value: Number(a.data[0].value),
    label: a.data[0].value_classification,
    source: "alternative.me",
    history: a.data.map((x) => ({ t: Number(x.timestamp) * 1000, v: Number(x.value) })).reverse(),
  };
}
