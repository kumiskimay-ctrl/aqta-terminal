import { snapshot, failure } from "@/server/cache";
import { TRENDING_KEY, loadTrending } from "@/server/snapshots";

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

export async function GET() {
  try {
    const { value, at, stale } = await snapshot(TRENDING_KEY, 300000, loadTrending);
    return Response.json({ ...value, at, stale } satisfies TrendingData);
  } catch (error) {
    return failure(error);
  }
}
