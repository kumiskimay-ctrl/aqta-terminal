import type { NextRequest } from "next/server";
import { cached, failure, getJson, settled } from "@/server/cache";
import { binanceAll, binanceOi, bybitAll, hyperliquidAll, okxAll, okxFunding, okxHistory, type VenueRow } from "@/server/derivs";

/** Satu koin di semua bursa + riwayat OI, long/short, taker buy/sell (OKX Rubik), dan premium Coinbase. Cache 60 detik. */
export const dynamic = "force-dynamic";

export interface DerivOverview {
  at: number;
  stale: boolean;
  coin: string;
  venues: VenueRow[];
  history: Awaited<ReturnType<typeof okxHistory>>;
  /** Premium Coinbase (USD) vs OKX (USDT) dalam persen; hanya BTC & ETH */
  coinbasePremium: number | null;
}

export async function GET(req: NextRequest) {
  const coin = (req.nextUrl.searchParams.get("coin") ?? "BTC").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 15);
  const period = ["5m", "1H", "4H", "1D"].includes(req.nextUrl.searchParams.get("period") ?? "") ? req.nextUrl.searchParams.get("period")! : "1H";
  try {
    const { value, at, stale } = await cached(`derivs:ov:${coin}:${period}`, 60_000, async () => {
      const [bin, byb, okx, hl, hist, okxF] = await Promise.allSettled([
        cached("derivs:binance", 60_000, binanceAll),
        cached("derivs:bybit", 60_000, bybitAll),
        cached("derivs:okx", 60_000, okxAll),
        cached("derivs:hl", 60_000, hyperliquidAll),
        okxHistory(coin, period),
        okxFunding(coin),
      ]);
      const pick = (r: PromiseSettledResult<{ value: VenueRow[] }>) => settled(r)?.value.find((x) => x.coin === coin) ?? null;
      const venues = [pick(bin), pick(byb), pick(okx), pick(hl)].filter((x): x is VenueRow => x != null);
      const o = venues.find((v) => v.venue === "OKX");
      if (o) o.funding = settled(okxF);
      const b = venues.find((v) => v.venue === "Binance");
      if (b) b.oiUsd = await binanceOi(coin, b.price).catch(() => null);

      let coinbasePremium: number | null = null;
      if (coin === "BTC" || coin === "ETH") {
        const [cb, ok] = await Promise.allSettled([
          getJson<{ price: string }>(`https://api.exchange.coinbase.com/products/${coin}-USD/ticker`),
          getJson<{ data: { last: string }[] }>(`https://www.okx.com/api/v5/market/ticker?instId=${coin}-USDT`),
        ]);
        const c = Number(settled(cb)?.price);
        const x = Number(settled(ok)?.data?.[0]?.last);
        if (c && x) coinbasePremium = (c / x - 1) * 100;
      }
      if (!venues.length && !settled(hist)?.oi.length) throw new Error(`${coin} tidak punya perpetual di Binance, Bybit, OKX, atau Hyperliquid`);
      return { coin, venues, history: settled(hist) ?? { oi: [], longShort: [], taker: [] }, coinbasePremium };
    });
    return Response.json({ ...value, at, stale } satisfies DerivOverview);
  } catch (error) {
    return failure(error);
  }
}
