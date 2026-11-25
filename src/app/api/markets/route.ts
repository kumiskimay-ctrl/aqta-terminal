import type { MarketsData, MarketRow } from "@/lib/types";
import { cached, failure, getJson } from "@/server/cache";

/** 200 kripto teratas dengan harga (CoinGecko publik), cache 90 detik. */
const SOURCE =
  "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=200&page=1&price_change_percentage=1h,24h,7d";

interface Raw {
  id: string;
  symbol: string;
  name: string;
  market_cap_rank: number | null;
  current_price: number | null;
  price_change_percentage_1h_in_currency?: number | null;
  price_change_percentage_24h_in_currency?: number | null;
  price_change_percentage_24h?: number | null;
  price_change_percentage_7d_in_currency?: number | null;
  total_volume: number | null;
  market_cap: number | null;
}

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const key = process.env.COINGECKO_API_KEY;
    const { value, at, stale } = await cached("markets", 90_000, async () => {
      const rows = await getJson<Raw[]>(SOURCE, { headers: key ? { "x-cg-demo-api-key": key } : {} });
      return rows.map(
        (r): MarketRow => ({
          id: r.id,
          symbol: r.symbol,
          name: r.name,
          rank: r.market_cap_rank,
          price: r.current_price,
          ch1h: r.price_change_percentage_1h_in_currency ?? null,
          ch24h: r.price_change_percentage_24h_in_currency ?? r.price_change_percentage_24h ?? null,
          ch7d: r.price_change_percentage_7d_in_currency ?? null,
          volume: r.total_volume,
          mcap: r.market_cap,
        }),
      );
    });
    return Response.json({ coins: value, at, stale } satisfies MarketsData);
  } catch (error) {
    return failure(error);
  }
}
