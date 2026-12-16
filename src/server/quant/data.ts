import { getJson } from "../cache";

/**
 * Pemuat data historis NYATA (Binance). Tanpa data sintetis. Setiap seri membawa asal-usul (provenance):
 * sumber, tanggal pertama/terakhir, jumlah bar, dan celah. Bar terakhir (belum tutup) selalu dibuang.
 */

export type Interval = "1h" | "4h" | "1d";
export const BAR_MS: Record<Interval, number> = { "1h": 3_600_000, "4h": 14_400_000, "1d": 86_400_000 };
export const PERIODS_PER_YEAR: Record<Interval, number> = { "1h": 8760, "4h": 2190, "1d": 365 };

export interface Provenance {
  source: string;
  symbol: string;
  interval: string;
  first: number;
  last: number;
  bars: number;
  /** jumlah bar yang hilang di tengah seri (celah) */
  gaps: number;
  fetchedAt: number;
  kind: "historis-lengkap" | "historis-terbatas";
  note?: string;
}
export interface BarSeries {
  t: number[]; // ms, awal bar
  o: number[];
  h: number[];
  l: number[];
  c: number[];
  /** volume quote (USDT) */
  qv: number[];
  /** volume quote taker-beli; null pada sumber tanpa data ini */
  tqv: number[] | null;
  prov: Provenance;
}

const FAPI = "https://fapi.binance.com";
const SPOT = "https://data-api.binance.vision";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getRetry<T>(url: string, tries = 4): Promise<T> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      return await getJson<T>(url);
    } catch (e) {
      last = e;
      const m = String((e as Error).message);
      await sleep(m.includes("429") || m.includes("418") ? 1200 * (i + 1) : 300 * (i + 1));
    }
  }
  throw last;
}

/** pool konkurensi terbatas agar aman dari rate limit */
export async function pool<T, R>(items: T[], size: number, fn: (x: T, i: number) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const out: PromiseSettledResult<R>[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        try {
          out[i] = { status: "fulfilled", value: await fn(items[i], i) };
        } catch (reason) {
          out[i] = { status: "rejected", reason };
        }
      }
    }),
  );
  return out;
}

const memo = new Map<string, { at: number; v: unknown }>();
async function memoized<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.v as T;
  const v = await load();
  memo.set(key, { at: Date.now(), v });
  if (memo.size > 120) memo.delete(memo.keys().next().value as string);
  return v;
}
const TTL = 6 * 3_600_000;

type Row = (string | number)[];
function toSeries(rows: Row[], source: string, symbol: string, interval: Interval, hasTaker: boolean, kind: Provenance["kind"], note?: string): BarSeries {
  const step = BAR_MS[interval];
  const now = Date.now();
  // buang bar yang belum tutup
  const closed = rows.filter((r) => Number(r[0]) + step <= now);
  const t = closed.map((r) => Number(r[0]));
  let gaps = 0;
  for (let i = 1; i < t.length; i++) gaps += Math.max(0, Math.round((t[i] - t[i - 1]) / step) - 1);
  return {
    t,
    o: closed.map((r) => Number(r[1])),
    h: closed.map((r) => Number(r[2])),
    l: closed.map((r) => Number(r[3])),
    c: closed.map((r) => Number(r[4])),
    qv: closed.map((r) => Number(r[7])),
    tqv: hasTaker ? closed.map((r) => Number(r[10])) : null,
    prov: { source, symbol, interval, first: t[0] ?? 0, last: t[t.length - 1] ?? 0, bars: t.length, gaps, fetchedAt: now, kind, note },
  };
}

async function paginateKlines(base: string, path: string, symbol: string, interval: Interval, limit: number, maxPages: number): Promise<Row[]> {
  const all: Row[] = [];
  let start = 0;
  for (let p = 0; p < maxPages; p++) {
    const rows = await getRetry<Row[]>(`${base}${path}?symbol=${symbol}&interval=${interval}&startTime=${start}&limit=${limit}`);
    if (!rows.length) break;
    all.push(...rows);
    if (rows.length < limit) break;
    start = Number(rows[rows.length - 1][0]) + BAR_MS[interval];
  }
  return all;
}

/** Spot Binance sejak listing (BTCUSDT sejak 2017-08). */
export function spotHistory(coin: string, interval: Interval, maxPages = 40): Promise<BarSeries> {
  const symbol = `${coin}USDT`;
  return memoized(`spot:${symbol}:${interval}`, TTL, async () => {
    const rows = await paginateKlines(SPOT, "/api/v3/klines", symbol, interval, 1000, maxPages);
    if (rows.length < 30) throw new Error(`Spot ${symbol} tidak punya cukup histori`);
    return toSeries(rows, "Binance Spot", symbol, interval, true, "historis-lengkap");
  });
}

/** Futures perpetual USDT sejak kontrak tersedia (BTCUSDT sejak 2019-09). Mencoba 1000X untuk koin mikro. */
export function futuresHistory(coin: string, interval: Interval, maxPages = 40): Promise<BarSeries> {
  return memoized(`fut:${coin}:${interval}`, TTL, async () => {
    for (const symbol of [`${coin}USDT`, `1000${coin}USDT`]) {
      try {
        const rows = await paginateKlines(FAPI, "/fapi/v1/klines", symbol, interval, 1500, maxPages);
        if (rows.length >= 30) return toSeries(rows, "Binance Futures (perp USDT-M)", symbol, interval, true, "historis-lengkap");
      } catch {
        /* coba simbol berikutnya */
      }
    }
    throw new Error(`Futures ${coin}USDT tidak tersedia`);
  });
}

export interface FundingPoint {
  t: number;
  rate: number;
}
/** Riwayat funding rate lengkap sejak kontrak (setiap 8 jam; interval bisa 4 jam pada beberapa kontrak). */
export function fundingHistory(symbol: string): Promise<{ points: FundingPoint[]; prov: Provenance }> {
  return memoized(`fund:${symbol}`, TTL, async () => {
    const pts: FundingPoint[] = [];
    let start = 0;
    for (let p = 0; p < 40; p++) {
      const rows = await getRetry<{ fundingTime: number; fundingRate: string }[]>(`${FAPI}/fapi/v1/fundingRate?symbol=${symbol}&startTime=${start}&limit=1000`);
      if (!rows.length) break;
      for (const r of rows) pts.push({ t: Number(r.fundingTime), rate: Number(r.fundingRate) });
      if (rows.length < 1000) break;
      start = Number(rows[rows.length - 1].fundingTime) + 1;
    }
    const now = Date.now();
    return { points: pts, prov: { source: "Binance Futures fundingRate", symbol, interval: "8h", first: pts[0]?.t ?? 0, last: pts[pts.length - 1]?.t ?? 0, bars: pts.length, gaps: 0, fetchedAt: now, kind: "historis-lengkap" as const } };
  });
}

/** Funding harian (jumlah semua pembayaran pada hari UTC itu) disejajarkan ke timestamp bar harian. */
export function dailyFunding(points: FundingPoint[], dayStarts: number[]): number[] {
  const out = new Array(dayStarts.length).fill(0);
  let j = 0;
  for (const p of points) {
    while (j < dayStarts.length - 1 && p.t >= dayStarts[j + 1]) j++;
    if (p.t >= dayStarts[j] && p.t < dayStarts[j] + BAR_MS["1d"]) out[j] += p.rate;
  }
  return out;
}

/** Riwayat open interest Binance: hanya ±30 hari terakhir (batas API). */
export function openInterestHistory(symbol: string, period: "1h" | "4h" | "1d" = "1d"): Promise<{ t: number[]; oiUsd: number[]; prov: Provenance }> {
  return memoized(`oi:${symbol}:${period}`, 30 * 60_000, async () => {
    const rows = await getRetry<{ sumOpenInterestValue: string; timestamp: number }[]>(`${FAPI}/futures/data/openInterestHist?symbol=${symbol}&period=${period}&limit=500`);
    const t = rows.map((r) => Number(r.timestamp));
    return {
      t,
      oiUsd: rows.map((r) => Number(r.sumOpenInterestValue)),
      prov: { source: "Binance openInterestHist", symbol, interval: period, first: t[0] ?? 0, last: t[t.length - 1] ?? 0, bars: t.length, gaps: 0, fetchedAt: Date.now(), kind: "historis-terbatas" as const, note: "API hanya menyimpan ±30 hari" },
    };
  });
}

/** Basis perpetual vs indeks (premium index klines): close = (mark − index)/index. */
export function premiumHistory(coin: string, interval: Interval, maxPages = 40): Promise<BarSeries> {
  return memoized(`prem:${coin}:${interval}`, TTL, async () => {
    for (const symbol of [`${coin}USDT`, `1000${coin}USDT`]) {
      try {
        const rows = await paginateKlines(FAPI, "/fapi/v1/premiumIndexKlines", symbol, interval, 1500, maxPages);
        if (rows.length >= 30) return toSeries(rows, "Binance premiumIndexKlines", symbol, interval, false, "historis-lengkap");
      } catch {
        /* lanjut */
      }
    }
    throw new Error(`Premium index ${coin} tidak tersedia`);
  });
}

export interface OiLong {
  t: number[];
  oiUsd: number[];
  source: string;
  first: number;
  days: number;
}
const DAY_MS = 86_400_000;
/**
 * Open interest harian berhistori panjang dari Bybit (linear USDT). Nilai USD = kontrak × close harian futures.
 * Tidak pernah melempar error: mengembalikan alasan kegagalan agar status data bisa ditampilkan apa adanya.
 */
export function openInterestLong(coin: string, closeByDay: Map<number, number>): Promise<{ series: OiLong | null; reason: string }> {
  return memoized(`oilong:${coin}`, 3 * 3_600_000, async () => {
    let lastReason = "tidak ada simbol yang cocok di Bybit";
    for (const sym of [`${coin}USDT`, `1000${coin}USDT`]) {
      try {
        const byDay = new Map<number, number>();
        let cursor = "";
        for (let page = 0; page < 14; page++) {
          const url = `https://api.bybit.com/v5/market/open-interest?category=linear&symbol=${sym}&intervalTime=1d&limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
          const r = await getRetry<{ retCode: number; retMsg: string; result?: { list?: { openInterest: string; timestamp: string }[]; nextPageCursor?: string } }>(url, 2);
          if (r.retCode !== 0) throw new Error(`Bybit: ${r.retMsg}`);
          const list = r.result?.list ?? [];
          if (!list.length) break;
          for (const x of list) {
            const day = Math.floor(Number(x.timestamp) / DAY_MS) * DAY_MS;
            const px = closeByDay.get(day);
            if (px && Number.isFinite(px)) byDay.set(day, Number(x.openInterest) * px);
          }
          cursor = r.result?.nextPageCursor ?? "";
          if (!cursor) break;
        }
        const t = [...byDay.keys()].sort((a, b) => a - b);
        if (t.length >= 30) return { series: { t, oiUsd: t.map((d) => byDay.get(d)!), source: "Bybit open-interest (1d)", first: t[0], days: t.length }, reason: "" };
        lastReason = `Bybit ${sym} hanya mengembalikan ${t.length} hari`;
      } catch (e) {
        lastReason = `Bybit ${sym}: ${String((e as Error).message).slice(0, 80)}`;
      }
    }
    return { series: null, reason: lastReason };
  });
}

export interface UniverseMember {
  coin: string;
  symbol: string;
  onboard: number;
  quoteVol24h: number;
}
/** Universe perpetual USDT yang SEDANG diperdagangkan, diurutkan volume 24j. CATATAN: pair yang sudah delisting tidak ada (survivorship bias). */
export function currentUniverse(): Promise<UniverseMember[]> {
  return memoized("universe", 3_600_000, async () => {
    const [info, tick] = await Promise.all([
      getRetry<{ symbols: { symbol: string; contractType: string; quoteAsset: string; status: string; onboardDate: number; baseAsset: string }[] }>(`${FAPI}/fapi/v1/exchangeInfo`),
      getRetry<{ symbol: string; quoteVolume: string }[]>(`${FAPI}/fapi/v1/ticker/24hr`),
    ]);
    const vol = new Map(tick.map((x) => [x.symbol, Number(x.quoteVolume)]));
    return info.symbols
      .filter((s) => s.contractType === "PERPETUAL" && s.quoteAsset === "USDT" && s.status === "TRADING" && /^[A-Z0-9]+$/.test(s.baseAsset))
      .map((s) => ({ coin: s.baseAsset, symbol: s.symbol, onboard: s.onboardDate, quoteVol24h: vol.get(s.symbol) ?? 0 }))
      .sort((a, b) => b.quoteVol24h - a.quoteVol24h);
  });
}

/** Sejajarkan banyak seri pada gabungan timestamp; sel kosong = NaN (tidak diisi/diinterpolasi). */
export function alignSeries(series: BarSeries[]): { t: number[]; c: number[][]; qv: number[][] } {
  const set = new Set<number>();
  for (const s of series) for (const t of s.t) set.add(t);
  const t = [...set].sort((a, b) => a - b);
  const pos = new Map(t.map((x, i) => [x, i]));
  const c = series.map((s) => {
    const a = new Array(t.length).fill(NaN);
    s.t.forEach((x, i) => (a[pos.get(x)!] = s.c[i]));
    return a;
  });
  const qv = series.map((s) => {
    const a = new Array(t.length).fill(NaN);
    s.t.forEach((x, i) => (a[pos.get(x)!] = s.qv[i]));
    return a;
  });
  return { t, c, qv };
}
