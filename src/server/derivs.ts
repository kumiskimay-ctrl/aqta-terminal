import { getJson } from "./cache";

/**
 * Adaptor derivatif publik (gratis, tanpa kunci): Binance, Bybit, OKX, Hyperliquid.
 * Funding dinormalisasi ke periode 8 jam agar bisa dibandingkan antar bursa.
 */

export type Venue = "Binance" | "Bybit" | "OKX" | "Hyperliquid";

export interface VenueRow {
  venue: Venue;
  coin: string;
  price: number | null;
  oiUsd: number | null;
  /** Funding per 8 jam (desimal, 0.0001 = 0.01%) */
  funding: number | null;
  volumeUsd: number | null;
  ch24h: number | null;
}

const n = (v: unknown) => {
  const x = typeof v === "number" ? v : Number(v);
  return Number.isFinite(x) ? x : null;
};

export async function binanceAll(): Promise<VenueRow[]> {
  const [prem, tick] = await Promise.all([
    getJson<{ symbol: string; markPrice: string; lastFundingRate: string }[]>("https://fapi.binance.com/fapi/v1/premiumIndex"),
    getJson<{ symbol: string; lastPrice: string; priceChangePercent: string; quoteVolume: string }[]>("https://fapi.binance.com/fapi/v1/ticker/24hr"),
  ]);
  const t = new Map(tick.map((x) => [x.symbol, x]));
  return prem
    .filter((p) => p.symbol.endsWith("USDT"))
    .map((p) => {
      const x = t.get(p.symbol);
      return {
        venue: "Binance" as const,
        coin: p.symbol.slice(0, -4),
        price: n(p.markPrice),
        oiUsd: null,
        funding: n(p.lastFundingRate),
        volumeUsd: n(x?.quoteVolume),
        ch24h: n(x?.priceChangePercent),
      };
    });
}

export async function bybitAll(): Promise<VenueRow[]> {
  const d = await getJson<{
    result: { list: { symbol: string; lastPrice: string; price24hPcnt: string; turnover24h: string; openInterestValue: string; fundingRate: string }[] };
  }>("https://api.bybit.com/v5/market/tickers?category=linear");
  return d.result.list
    .filter((x) => x.symbol.endsWith("USDT"))
    .map((x) => ({
      venue: "Bybit" as const,
      coin: x.symbol.slice(0, -4),
      price: n(x.lastPrice),
      oiUsd: n(x.openInterestValue),
      funding: n(x.fundingRate),
      volumeUsd: n(x.turnover24h),
      ch24h: (n(x.price24hPcnt) ?? 0) * 100,
    }));
}

export async function hyperliquidAll(): Promise<VenueRow[]> {
  const res = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ type: "metaAndAssetCtxs" }),
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`Hyperliquid menjawab ${res.status}`);
  const [meta, ctxs] = (await res.json()) as [
    { universe: { name: string; isDelisted?: boolean }[] },
    { funding: string; openInterest: string; markPx: string; prevDayPx: string; dayNtlVlm: string }[],
  ];
  return meta.universe
    .map((u, i) => {
      const c = ctxs[i];
      const px = n(c?.markPx);
      const prev = n(c?.prevDayPx);
      return {
        venue: "Hyperliquid" as const,
        coin: u.name.replace(/^k/, "1000"),
        price: px,
        oiUsd: px != null && n(c?.openInterest) != null ? px * n(c.openInterest)! : null,
        // Hyperliquid membayar funding tiap jam.
        funding: n(c?.funding) != null ? n(c.funding)! * 8 : null,
        volumeUsd: n(c?.dayNtlVlm),
        ch24h: px && prev ? (px / prev - 1) * 100 : null,
        delisted: u.isDelisted,
      };
    })
    .filter((r) => !r.delisted)
    .map(({ delisted: _d, ...r }) => r);
}

export async function okxAll(): Promise<VenueRow[]> {
  const [oi, tick] = await Promise.all([
    getJson<{ data: { instId: string; oiUsd: string }[] }>("https://www.okx.com/api/v5/public/open-interest?instType=SWAP"),
    getJson<{ data: { instId: string; last: string; open24h: string; volCcy24h: string }[] }>("https://www.okx.com/api/v5/market/tickers?instType=SWAP"),
  ]);
  const o = new Map(oi.data.map((x) => [x.instId, n(x.oiUsd)]));
  return tick.data
    .filter((x) => x.instId.endsWith("-USDT-SWAP"))
    .map((x) => {
      const px = n(x.last);
      const open = n(x.open24h);
      return {
        venue: "OKX" as const,
        coin: x.instId.split("-")[0],
        price: px,
        oiUsd: o.get(x.instId) ?? null,
        funding: null,
        volumeUsd: px != null && n(x.volCcy24h) != null ? px * n(x.volCcy24h)! : null,
        ch24h: px && open ? (px / open - 1) * 100 : null,
      };
    });
}

export async function okxFunding(coin: string): Promise<number | null> {
  const d = await getJson<{ data: { fundingRate: string }[] }>(`https://www.okx.com/api/v5/public/funding-rate?instId=${coin}-USDT-SWAP`);
  return n(d.data?.[0]?.fundingRate);
}

export async function binanceOi(coin: string, price: number | null): Promise<number | null> {
  const d = await getJson<{ openInterest: string }>(`https://fapi.binance.com/fapi/v1/openInterest?symbol=${coin}USDT`);
  const q = n(d.openInterest);
  return q != null && price != null ? q * price : null;
}

/** Riwayat OKX Rubik (gratis): OI & volume, rasio long/short akun, volume taker beli/jual. */
export async function okxHistory(coin: string, period = "1H") {
  const base = "https://www.okx.com/api/v5/rubik/stat";
  const [oiv, ls, taker] = await Promise.allSettled([
    getJson<{ data: [string, string, string][] }>(`${base}/contracts/open-interest-volume?ccy=${coin}&period=${period}`),
    getJson<{ data: [string, string][] }>(`${base}/contracts/long-short-account-ratio?ccy=${coin}&period=${period}`),
    getJson<{ data: [string, string, string][] }>(`${base}/taker-volume?ccy=${coin}&instType=CONTRACTS&period=${period}`),
  ]);
  const ok = <T,>(r: PromiseSettledResult<{ data: T[] }>) => (r.status === "fulfilled" ? r.value.data : []);
  return {
    oi: ok(oiv).map(([t, o, v]) => ({ t: Number(t), oi: Number(o), vol: Number(v) })).reverse(),
    longShort: ok(ls).map(([t, r]) => ({ t: Number(t), v: Number(r) })).reverse(),
    taker: ok(taker).map(([t, s, b]) => ({ t: Number(t), sell: Number(s), buy: Number(b) })).reverse(),
  };
}
