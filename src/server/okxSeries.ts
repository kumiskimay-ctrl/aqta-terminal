import { getJson } from "./cache";

/**
 * Deret waktu derivatif OKX (gratis, tanpa kunci, tidak diblokir di region mana pun):
 * candle perpetual, open interest, rasio long/short akun, volume taker beli/jual, funding.
 * Endpoint "rubik" dibatasi ±5 panggilan / 2 detik, jadi halaman diambil berurutan.
 */
const OKX = "https://www.okx.com/api/v5";

export type Tf = "5m" | "15m" | "1H" | "4H" | "1D";
export const TFS: Tf[] = ["5m", "15m", "1H", "4H", "1D"];
export const TF_SEC: Record<Tf, number> = { "5m": 300, "15m": 900, "1H": 3600, "4H": 14400, "1D": 86400 };

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  /** Volume dalam USD (quote) */
  volume: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let nextSlot = 0;
/** Antrian global untuk endpoint rubik: panggilan dimulai paling cepat tiap 420 ms (batas OKX 5 per 2 detik). */
async function rubik<T>(path: string): Promise<T> {
  const now = Date.now();
  const at = Math.max(now, nextSlot);
  nextSlot = at + 420;
  if (at > now) await sleep(at - now);
  return getJson<T>(`${OKX}${path}`);
}

/** Ambil beberapa halaman (terbaru → lama) dengan parameter `end`/`after` = waktu tertua sebelumnya. */
async function pages(fetchPage: (cursor: string | null) => Promise<string[][]>, maxPages: number): Promise<string[][]> {
  const out: string[][] = [];
  let cursor: string | null = null;
  for (let i = 0; i < maxPages; i++) {
    const rows: string[][] = await fetchPage(cursor).catch(() => [] as string[][]);
    if (!rows.length) break;
    out.push(...rows);
    cursor = rows[rows.length - 1][0];
    if (rows.length < 100) break;
  }
  const seen = new Set<string>();
  return out.filter((r) => (seen.has(r[0]) ? false : (seen.add(r[0]), true))).sort((a, b) => Number(a[0]) - Number(b[0]));
}

export function instId(coin: string) {
  return `${coin.toUpperCase().replace(/[^A-Z0-9]/g, "")}-USDT-SWAP`;
}

export async function okxCandles(coin: string, tf: Tf | "1m" | "30m" | "1W", maxPages = 3): Promise<Candle[]> {
  const id = instId(coin);
  const rows = await pages(
    (c) => getJson<{ data: string[][] }>(`${OKX}/market/history-candles?instId=${id}&bar=${tf}&limit=100${c ? `&after=${c}` : ""}`).then((d) => d.data),
    maxPages,
  );
  return rows.map((r) => ({
    time: Number(r[0]) / 1000,
    open: Number(r[1]),
    high: Number(r[2]),
    low: Number(r[3]),
    close: Number(r[4]),
    volume: Number(r[7]),
  }));
}

/** Open interest dalam USD per candle. */
export async function okxOi(coin: string, tf: Tf, maxPages = 3) {
  const rows = await pages(
    (c) => rubik<{ data: string[][] }>(`/rubik/stat/contracts/open-interest-history?instId=${instId(coin)}&period=${tf}&limit=100${c ? `&end=${c}` : ""}`).then((d) => d.data),
    maxPages,
  );
  return rows.map((r) => ({ time: Number(r[0]) / 1000, value: Number(r[3]) }));
}

/** Volume taker per candle dalam USD: beli agresif vs jual agresif. */
export async function okxTaker(coin: string, tf: Tf, maxPages = 3) {
  const rows = await pages(
    (c) => rubik<{ data: string[][] }>(`/rubik/stat/taker-volume-contract?instId=${instId(coin)}&period=${tf}&limit=100&unit=2${c ? `&end=${c}` : ""}`).then((d) => d.data),
    maxPages,
  );
  return rows.map((r) => ({ time: Number(r[0]) / 1000, sell: Number(r[1]), buy: Number(r[2]) }));
}

/** Rasio akun long / short. */
export async function okxLongShort(coin: string, tf: Tf, maxPages = 3) {
  const rows = await pages(
    (c) =>
      rubik<{ data: string[][] }>(`/rubik/stat/contracts/long-short-account-ratio-contract?instId=${instId(coin)}&period=${tf}&limit=100${c ? `&end=${c}` : ""}`).then(
        (d) => d.data,
      ),
    maxPages,
  );
  return rows.map((r) => ({ time: Number(r[0]) / 1000, value: Number(r[1]) }));
}

/** Riwayat funding (tiap 8 jam), dalam persen. */
export async function okxFundingHistory(coin: string, maxPages = 2) {
  const out: { time: number; value: number }[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < maxPages; i++) {
    const d: { data: { fundingTime: string; realizedRate?: string; fundingRate: string }[] } = await getJson(
      `${OKX}/public/funding-rate-history?instId=${instId(coin)}&limit=100${cursor ? `&after=${cursor}` : ""}`,
    );
    if (!d.data.length) break;
    out.push(...d.data.map((f) => ({ time: Number(f.fundingTime) / 1000, value: Number(f.realizedRate || f.fundingRate) * 100 })));
    cursor = d.data[d.data.length - 1].fundingTime;
    if (d.data.length < 100) break;
  }
  return out.sort((a, b) => a.time - b.time);
}
