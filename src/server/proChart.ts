import { getJson } from "./cache";
import { instId, okxCandles, okxFundingHistory, okxLongShort, okxOi, okxTaker, type Tf as OkxTf } from "./okxSeries";

/**
 * Data Pro Chart (ala CoinGlass/TradingView): candle + metrik derivatif gabungan lintas bursa.
 * Setiap sumber opsional: bursa yang diblokir/gagal dilewati dan dicatat di `sources`.
 *  - Candle: Binance Futures (utama) → OKX (cadangan)
 *  - Delta futures (taker beli−jual): Binance Futures klines + OKX
 *  - Delta spot: Binance Spot klines + OKX spot
 *  - Open interest: Binance + OKX + Bybit → candle OI
 *  - Funding tertimbang OI: Binance + OKX
 *  - Rasio long/short akun: OKX
 */

export type ProTf = "1m" | "5m" | "15m" | "30m" | "1H" | "4H" | "1D" | "1W";
export const PRO_TFS: ProTf[] = ["1m", "5m", "15m", "30m", "1H", "4H", "1D", "1W"];
const SEC: Record<ProTf, number> = { "1m": 60, "5m": 300, "15m": 900, "30m": 1800, "1H": 3600, "4H": 14400, "1D": 86400, "1W": 604800 };
const BN: Record<ProTf, string> = { "1m": "1m", "5m": "5m", "15m": "15m", "30m": "30m", "1H": "1h", "4H": "4h", "1D": "1d", "1W": "1w" };
const BN_OI: Partial<Record<ProTf, string>> = { "1m": "5m", "5m": "5m", "15m": "15m", "30m": "30m", "1H": "1h", "4H": "4h", "1D": "1d" };
const OKX_RUBIK: Partial<Record<ProTf, string>> = { "5m": "5m", "15m": "15m", "30m": "30m", "1H": "1H", "4H": "4H", "1D": "1D", "1W": "1W" };
const OKX_SPOT: Partial<Record<ProTf, string>> = { "5m": "5m", "15m": "5m", "30m": "5m", "1H": "1H", "4H": "1H", "1D": "1D", "1W": "1D" };
const BY_OI: Partial<Record<ProTf, string>> = { "1m": "5min", "5m": "5min", "15m": "15min", "30m": "30min", "1H": "1h", "4H": "4h", "1D": "1d" };

export interface ProBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}
export interface OiCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
}
export interface ProChartData {
  coin: string;
  tf: ProTf;
  exchange: string;
  bars: ProBar[];
  /** Selaras dengan `bars` (null = tak ada data) */
  futDelta: (number | null)[];
  spotDelta: (number | null)[];
  oi: (OiCandle | null)[];
  funding: (number | null)[];
  longShort: (number | null)[];
  sources: Record<"candles" | "futDelta" | "spotDelta" | "oi" | "funding" | "longShort", string[]>;
}

type Series = Map<number, number>;

/** Cari bar yang memuat waktu t (bar harian OKX mulai 16:00 UTC, Binance 00:00 UTC, jadi tidak bisa dibulatkan). */
function barIndex(times: number[], s: number) {
  return (t: number): number => {
    let lo = 0;
    let hi = times.length - 1;
    if (hi < 0 || t < times[0] || t >= times[hi] + s) return -1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (times[mid] <= t) lo = mid;
      else hi = mid - 1;
    }
    return t < times[lo] + s ? lo : -1;
  };
}

/** Jumlahkan titik ke bar yang memuatnya; kunci = waktu bar. */
function bucket(points: [number, number][], times: number[], s: number): Series {
  const idx = barIndex(times, s);
  const m: Series = new Map();
  for (const [t, v] of points) {
    const i = idx(t);
    if (i < 0) continue;
    m.set(times[i], (m.get(times[i]) ?? 0) + v);
  }
  return m;
}

/* ----------------------------------------------------------- Binance */

async function binanceKlines(host: "fapi" | "spot", sym: string, tf: ProTf, limit: number) {
  const url =
    host === "fapi"
      ? `https://fapi.binance.com/fapi/v1/klines?symbol=${sym}&interval=${BN[tf]}&limit=${Math.min(limit, 1500)}`
      : `https://api.binance.com/api/v3/klines?symbol=${sym}&interval=${BN[tf]}&limit=${Math.min(limit, 1000)}`;
  const k = await getJson<(string | number)[][]>(url);
  return k.map((r) => ({
    time: Number(r[0]) / 1000,
    open: Number(r[1]),
    high: Number(r[2]),
    low: Number(r[3]),
    close: Number(r[4]),
    volume: Number(r[7]),
    buy: Number(r[10]),
  }));
}

async function binanceOiHist(sym: string, tf: ProTf, from: number): Promise<Series> {
  const period = BN_OI[tf];
  if (!period) return new Map();
  const out: Series = new Map();
  const step = (tf === "1m" ? 300 : SEC[tf]) * 1000;
  let start = Math.max(from * 1000, Date.now() - 29.5 * 86400_000);
  for (let i = 0; i < 4 && start < Date.now(); i++) {
    const end = Math.min(Date.now(), start + step * 499);
    const rows = await getJson<{ timestamp: number; sumOpenInterestValue: string }[]>(
      `https://fapi.binance.com/futures/data/openInterestHist?symbol=${sym}&period=${period}&limit=500&startTime=${start}&endTime=${end}`,
    );
    rows.forEach((r) => out.set(r.timestamp / 1000, Number(r.sumOpenInterestValue)));
    start = end + step;
  }
  if (!out.size) throw new Error("kosong");
  return out;
}

async function binanceFunding(sym: string): Promise<[number, number][]> {
  const rows = await getJson<{ fundingTime: number; fundingRate: string }[]>(`https://fapi.binance.com/fapi/v1/fundingRate?symbol=${sym}&limit=1000`);
  return rows.map((r) => [r.fundingTime / 1000, Number(r.fundingRate) * 100]);
}

/* ----------------------------------------------------------- Bybit */

async function bybitOi(sym: string, tf: ProTf, from: number, closeAt: (t: number) => number | null): Promise<Series> {
  const iv = BY_OI[tf];
  if (!iv) return new Map();
  const out: Series = new Map();
  let cursor = "";
  for (let i = 0; i < 4; i++) {
    const d = await getJson<{ result: { list: { openInterest: string; timestamp: string }[]; nextPageCursor?: string } }>(
      `https://api.bybit.com/v5/market/open-interest?category=linear&symbol=${sym}&intervalTime=${iv}&startTime=${from * 1000}&endTime=${Date.now()}&limit=200${cursor ? `&cursor=${cursor}` : ""}`,
    );
    for (const r of d.result.list) {
      const t = Number(r.timestamp) / 1000;
      const px = closeAt(t);
      if (px) out.set(t, Number(r.openInterest) * px);
    }
    cursor = d.result.nextPageCursor ?? "";
    if (!cursor || !d.result.list.length) break;
  }
  if (!out.size) throw new Error("kosong");
  return out;
}

/* ----------------------------------------------------------- OKX */

async function okxSpotTaker(coin: string, tf: ProTf): Promise<[number, number][]> {
  const p = OKX_SPOT[tf];
  if (!p) return [];
  const d = await getJson<{ data: string[][] }>(`https://www.okx.com/api/v5/rubik/stat/taker-volume?ccy=${coin}&instType=SPOT&period=${p}`);
  // [ts, sellVol, buyVol] dalam koin
  return d.data.map((r) => [Number(r[0]) / 1000, Number(r[2]) - Number(r[1])]);
}

/* ----------------------------------------------------------- utama */

export async function proChart(coin: string, tf: ProTf, prefer: "binance" | "okx"): Promise<ProChartData> {
  const C = coin.toUpperCase();
  const sym = `${C}USDT`;
  const limit = 500;
  const s = SEC[tf];
  const pages = Math.ceil(limit / 100);
  // Endpoint rubik OKX antre ±450 ms per panggilan: ambil 300 bar terakhir saja supaya muat cepat.
  const rp = 3;
  const okxTf = OKX_RUBIK[tf] as OkxTf | undefined;
  const sources: ProChartData["sources"] = { candles: [], futDelta: [], spotDelta: [], oi: [], funding: [], longShort: [] };

  // Semua sumber yang tidak bergantung pada candle dimulai bersamaan (rubik OKX tetap antre di belakang layar).
  const settle = <T,>(p: Promise<T>) => p.then((value) => ({ status: "fulfilled" as const, value }), (reason: unknown) => ({ status: "rejected" as const, reason }));
  const early = {
    bnSpot: settle(binanceKlines("spot", sym, tf, limit)),
    okxTk: settle(okxTf ? okxTaker(C, okxTf, rp) : Promise.reject(new Error("tf"))),
    okxSpot: settle(okxSpotTaker(C, tf)),
    okxOiS: settle(okxTf || tf === "1m" ? okxOi(C, okxTf ?? "5m", tf === "1m" ? 2 : rp) : Promise.reject(new Error("tf"))),
    okxF: settle(okxFundingHistory(C, s >= 14400 ? 4 : 2)),
    bnF: settle(binanceFunding(sym)),
    ls: settle(okxTf ? okxLongShort(C, okxTf, 2) : Promise.reject(new Error("tf"))),
  };
  const okxBarsP = okxCandles(C, tf, pages).catch(() => [] as ProBar[]);

  // Candle + delta futures Binance sekaligus (kline memuat volume taker beli).
  const bnFut = await binanceKlines("fapi", sym, tf, limit).catch(() => null);
  let bars: ProBar[];
  let exchange: string;
  if (bnFut?.length && prefer === "binance") {
    bars = bnFut.map(({ time, open, high, low, close, volume }) => ({ time, open, high, low, close, volume }));
    exchange = "Binance";
  } else {
    const rows = await okxBarsP;
    if (!rows.length) {
      if (bnFut?.length) {
        bars = bnFut.map(({ time, open, high, low, close, volume }) => ({ time, open, high, low, close, volume }));
        exchange = "Binance";
      } else throw new Error(`${C} tidak tersedia sebagai perpetual USDT di Binance maupun OKX`);
    } else {
      bars = rows;
      exchange = "OKX";
    }
  }
  sources.candles.push(exchange);
  const from = bars[0].time;
  const times = bars.map((b) => b.time);
  const idxOf = barIndex(times, s);
  const closeAt = (t: number) => {
    const i = idxOf(t);
    return i < 0 ? null : bars[i].close;
  };

  const [bnOi, byOi] = await Promise.allSettled([binanceOiHist(sym, tf, from), bybitOi(sym, tf, from, closeAt)]);
  const [bnSpot, okxTk, okxSpot, okxOiS, okxF, bnF, ls] = await Promise.all([early.bnSpot, early.okxTk, early.okxSpot, early.okxOiS, early.okxF, early.bnF, early.ls]);

  // Delta futures
  const fut: Series = new Map();
  const addTo = (m: Series, t: number, v: number) => m.set(t, (m.get(t) ?? 0) + v);
  if (bnFut?.length) {
    bucket(
      bnFut.map((k) => [k.time, k.buy - (k.volume - k.buy)]),
      times,
      s,
    ).forEach((v, t) => addTo(fut, t, v));
    sources.futDelta.push("Binance");
  }
  if (okxTk.status === "fulfilled" && okxTk.value.length) {
    bucket(
      okxTk.value.map((t) => [t.time, t.buy - t.sell]),
      times,
      s,
    ).forEach((v, t) => addTo(fut, t, v));
    sources.futDelta.push("OKX");
  }

  // Delta spot
  const spot: Series = new Map();
  if (bnSpot.status === "fulfilled" && bnSpot.value.length) {
    bucket(
      bnSpot.value.map((k) => [k.time, k.buy - (k.volume - k.buy)]),
      times,
      s,
    ).forEach((v, t) => addTo(spot, t, v));
    sources.spotDelta.push("Binance");
  }
  if (okxSpot.status === "fulfilled" && okxSpot.value.length) {
    bucket(okxSpot.value, times, s).forEach((v, t) => {
      const px = closeAt(t);
      if (px) addTo(spot, t, v * px);
    });
    sources.spotDelta.push("OKX");
  }

  // Open interest (USD) gabungan: isi maju per bursa lalu jumlahkan per bar.
  const oiSources: [string, Series][] = [];
  if (okxOiS.status === "fulfilled" && okxOiS.value.length) oiSources.push(["OKX", new Map(okxOiS.value.map((o) => [o.time, o.value]))]);
  if (bnOi.status === "fulfilled" && bnOi.value.size) oiSources.push(["Binance", bnOi.value]);
  if (byOi.status === "fulfilled" && byOi.value.size) oiSources.push(["Bybit", byOi.value]);
  sources.oi = oiSources.map(([n]) => n);
  const oiClose: (number | null)[] = bars.map(() => null);
  for (const [, ser] of oiSources) {
    const pts = [...ser].sort((a, b) => a[0] - b[0]);
    let k = 0;
    let last: number | null = null;
    bars.forEach((b, i) => {
      while (k < pts.length && pts[k][0] <= b.time + s - 1) last = pts[k++][1];
      if (last != null) oiClose[i] = (oiClose[i] ?? 0) + last;
    });
  }
  const oi: (OiCandle | null)[] = oiClose.map((c, i) => {
    if (c == null) return null;
    const o = oiClose[i - 1] ?? c;
    return { time: bars[i].time, open: o, close: c, high: Math.max(o, c), low: Math.min(o, c) };
  });

  // Funding tertimbang OI (rate terakhir yang berlaku di tiap bar)
  const fSeries: { name: string; pts: [number, number][]; weight: number }[] = [];
  const lastOi = (name: string) => oiSources.find(([n]) => n === name)?.[1];
  const latest = (m?: Series) => (m && m.size ? [...m].sort((a, b) => b[0] - a[0])[0][1] : 1);
  if (okxF.status === "fulfilled" && okxF.value.length) fSeries.push({ name: "OKX", pts: okxF.value.map((f) => [f.time, f.value]), weight: latest(lastOi("OKX")) });
  if (bnF.status === "fulfilled" && bnF.value.length) fSeries.push({ name: "Binance", pts: bnF.value, weight: latest(lastOi("Binance")) });
  sources.funding = fSeries.map((f) => f.name);
  const funding: (number | null)[] = bars.map((b) => {
    let w = 0;
    let acc = 0;
    for (const f of fSeries) {
      let v: number | null = null;
      for (const [t, r] of f.pts) if (t <= b.time + s - 1) v = r;
      if (v != null) {
        acc += v * f.weight;
        w += f.weight;
      }
    }
    return w ? acc / w : null;
  });

  // Rasio long/short akun (OKX)
  const lsMap = new Map<number, number>();
  if (ls.status === "fulfilled")
    for (const p of ls.value) {
      const i = idxOf(p.time);
      if (i >= 0) lsMap.set(times[i], p.value);
    }
  if (lsMap.size) sources.longShort.push("OKX");

  return {
    coin: C,
    tf,
    exchange,
    bars,
    futDelta: bars.map((b) => fut.get(b.time) ?? null),
    spotDelta: bars.map((b) => spot.get(b.time) ?? null),
    oi,
    funding,
    longShort: bars.map((b) => lsMap.get(b.time) ?? null),
    sources,
  };
}

/** Ringkasan satu koin untuk panel samping: rentang 24 jam & rasio long/short. */
export async function proTicker(coin: string) {
  const C = coin.toUpperCase();
  const [t, ls] = await Promise.allSettled([
    getJson<{ data: { last: string; open24h: string; high24h: string; low24h: string; volCcy24h: string }[] }>(
      `https://www.okx.com/api/v5/market/ticker?instId=${instId(C)}`,
    ),
    getJson<{ data: [string, string][] }>(`https://www.okx.com/api/v5/rubik/stat/contracts/long-short-account-ratio?ccy=${C}&period=1D`),
  ]);
  const tk = t.status === "fulfilled" ? t.value.data[0] : undefined;
  const ratio = ls.status === "fulfilled" && ls.value.data[0] ? Number(ls.value.data[0][1]) : null;
  return {
    price: tk ? Number(tk.last) : null,
    open24h: tk ? Number(tk.open24h) : null,
    high24h: tk ? Number(tk.high24h) : null,
    low24h: tk ? Number(tk.low24h) : null,
    longPct: ratio != null ? (ratio / (1 + ratio)) * 100 : null,
  };
}
