import type { NextRequest } from "next/server";
import { cached, failure } from "@/server/cache";
import { TFS, okxCandles, okxFundingHistory, okxLongShort, okxOi, okxTaker, type Candle, type Tf } from "@/server/okxSeries";

/**
 * Data chart derivatif ala CoinGlass untuk satu koin (perpetual USDT OKX):
 * candle + open interest + volume taker (delta & CVD) + rasio long/short + funding. Cache 60 detik.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export interface DerivChartData {
  at: number;
  stale: boolean;
  coin: string;
  tf: Tf;
  candles: Candle[];
  oi: { time: number; value: number }[];
  taker: { time: number; buy: number; sell: number }[];
  longShort: { time: number; value: number }[];
  funding: { time: number; value: number }[];
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const coin = (sp.get("coin") ?? "BTC").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 15) || "BTC";
  const tf = (TFS as string[]).includes(sp.get("tf") ?? "") ? (sp.get("tf") as Tf) : "1H";
  try {
    const { value, at, stale } = await cached(`dchart:${coin}:${tf}`, 60_000, async () => {
      const [candles, oi, taker, longShort, funding] = await Promise.all([
        okxCandles(coin, tf, 3),
        okxOi(coin, tf, 3),
        okxTaker(coin, tf, 3),
        okxLongShort(coin, tf, 3),
        okxFundingHistory(coin, tf === "1D" ? 3 : 1).catch(() => []),
      ]);
      if (!candles.length) throw new Error(`${coin} tidak ada sebagai perpetual USDT di OKX`);
      return { coin, tf, candles, oi, taker, longShort, funding };
    });
    return Response.json({ ...value, at, stale } satisfies DerivChartData);
  } catch (error) {
    return failure(error);
  }
}
