import type { BoardRow, DerivsBoard, DerivsDetail, Point } from "@/lib/types";
import { cached, failure, getJson, settled } from "@/server/cache";

/** Derivatif dari endpoint publik Binance USD-M futures. Tanpa ?symbol: papan funding semua perp. */
const FAPI = "https://fapi.binance.com";

interface Premium {
  symbol: string;
  markPrice: string;
  indexPrice: string;
  lastFundingRate: string;
  nextFundingTime: number;
}
interface Ticker {
  symbol: string;
  lastPrice: string;
  priceChangePercent: string;
  quoteVolume: string;
}

export const dynamic = "force-dynamic";

const series = <T,>(rows: T[] | null, t: (r: T) => number, v: (r: T) => string): Point[] =>
  (rows ?? []).map((r) => ({ t: t(r), v: Number(v(r)) })).filter((p) => Number.isFinite(p.v));

async function detail(symbol: string): Promise<Omit<DerivsDetail, "at" | "stale">> {
  const hist = `symbol=${symbol}&period=1h&limit=72`;
  const [premium, ticker, oi, oiHist, longShort, taker, funding] = await Promise.allSettled([
    getJson<Premium>(`${FAPI}/fapi/v1/premiumIndex?symbol=${symbol}`),
    getJson<Ticker>(`${FAPI}/fapi/v1/ticker/24hr?symbol=${symbol}`),
    getJson<{ openInterest: string }>(`${FAPI}/fapi/v1/openInterest?symbol=${symbol}`),
    getJson<{ sumOpenInterestValue: string; timestamp: number }[]>(`${FAPI}/futures/data/openInterestHist?${hist}`),
    getJson<{ longShortRatio: string; timestamp: number }[]>(`${FAPI}/futures/data/globalLongShortAccountRatio?${hist}`),
    getJson<{ buySellRatio: string; timestamp: number }[]>(`${FAPI}/futures/data/takerlongshortRatio?${hist}`),
    getJson<{ fundingRate: string; fundingTime: number }[]>(`${FAPI}/fapi/v1/fundingRate?symbol=${symbol}&limit=60`),
  ]);
  const p = settled(premium);
  if (!p) throw new Error(`Binance tidak punya perp ${symbol}, atau tidak terjangkau`);
  const mark = Number(p.markPrice);
  const t = settled(ticker);
  const contracts = settled(oi);
  return {
    symbol,
    mark,
    index: Number(p.indexPrice),
    funding: Number(p.lastFundingRate),
    nextFunding: p.nextFundingTime,
    price24h: t ? Number(t.priceChangePercent) : null,
    volume24h: t ? Number(t.quoteVolume) : null,
    oi: contracts ? Number(contracts.openInterest) * mark : null,
    oiHist: series(settled(oiHist), (r) => r.timestamp, (r) => r.sumOpenInterestValue),
    longShort: series(settled(longShort), (r) => r.timestamp, (r) => r.longShortRatio),
    takerRatio: series(settled(taker), (r) => r.timestamp, (r) => r.buySellRatio),
    fundingHist: series(settled(funding), (r) => r.fundingTime, (r) => r.fundingRate),
  };
}

async function board(): Promise<BoardRow[]> {
  const [premiums, tickers] = await Promise.all([
    getJson<Premium[]>(`${FAPI}/fapi/v1/premiumIndex`),
    getJson<Ticker[]>(`${FAPI}/fapi/v1/ticker/24hr`),
  ]);
  const funding = new Map(premiums.map((p) => [p.symbol, Number(p.lastFundingRate)]));
  return tickers
    .filter((t) => t.symbol.endsWith("USDT") && funding.has(t.symbol))
    .map((t) => ({
      symbol: t.symbol,
      base: t.symbol.slice(0, -4),
      price: Number(t.lastPrice),
      ch24h: Number(t.priceChangePercent),
      funding: funding.get(t.symbol) ?? 0,
      volume: Number(t.quoteVolume),
    }))
    .sort((a, b) => b.volume - a.volume)
    .slice(0, 100);
}

export async function GET(request: Request) {
  const symbol = new URL(request.url).searchParams.get("symbol")?.toUpperCase();
  try {
    if (!symbol) {
      const { value, at, stale } = await cached("derivs:board", 30_000, board);
      return Response.json({ rows: value, at, stale } satisfies DerivsBoard);
    }
    if (!/^[A-Z0-9]{3,24}$/.test(symbol)) return Response.json({ error: "simbol tidak valid" }, { status: 400 });
    const { value, at, stale } = await cached(`derivs:${symbol}`, 30_000, () => detail(symbol));
    return Response.json({ ...value, at, stale } satisfies DerivsDetail);
  } catch (error) {
    return failure(error);
  }
}
