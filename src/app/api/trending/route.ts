import { cached, failure, getJson } from "@/server/cache";
import { GECKO, geckoHeaders } from "@/server/sources";

/** Koin & kategori trending CoinGecko (pencarian terbanyak 24 jam). Cache 5 menit. */
export const dynamic = "force-dynamic";

export interface TrendingCoin {
  id: string;
  symbol: string;
  name: string;
  rank: number | null;
  thumb: string;
  price: number | null;
  ch24h: number | null;
  mcap: string | null;
  volume: string | null;
  sparkline: string | null;
}
export interface TrendingData {
  at: number;
  stale: boolean;
  coins: TrendingCoin[];
  categories: { id: number; name: string; slug: string; ch1h: number | null; ch24h: number | null; mcap: number | null; coins: number | null }[];
}

interface Raw {
  coins: {
    item: {
      id: string;
      symbol: string;
      name: string;
      market_cap_rank: number | null;
      small: string;
      data?: {
        price?: number;
        price_change_percentage_24h?: { usd?: number };
        market_cap?: string;
        total_volume?: string;
        sparkline?: string;
      };
    };
  }[];
  categories: {
    id: number;
    name: string;
    slug: string;
    coins_count?: number;
    data?: { market_cap?: number; market_cap_1h_change?: number; market_cap_change_percentage_24h?: { usd?: number } };
  }[];
}

export async function GET() {
  try {
    const { value, at, stale } = await cached("trending", 300_000, async () => {
      const d = await getJson<Raw>(`${GECKO}/search/trending`, { headers: geckoHeaders() });
      return {
        coins: d.coins.map(({ item: c }) => ({
          id: c.id,
          symbol: c.symbol,
          name: c.name,
          rank: c.market_cap_rank,
          thumb: c.small,
          price: c.data?.price ?? null,
          ch24h: c.data?.price_change_percentage_24h?.usd ?? null,
          mcap: c.data?.market_cap ?? null,
          volume: c.data?.total_volume ?? null,
          sparkline: c.data?.sparkline ?? null,
        })),
        categories: (d.categories ?? []).map((k) => ({
          id: k.id,
          name: k.name,
          slug: k.slug,
          ch1h: k.data?.market_cap_1h_change ?? null,
          ch24h: k.data?.market_cap_change_percentage_24h?.usd ?? null,
          mcap: k.data?.market_cap ?? null,
          coins: k.coins_count ?? null,
        })),
      };
    });
    return Response.json({ ...value, at, stale } satisfies TrendingData);
  } catch (error) {
    return failure(error);
  }
}
