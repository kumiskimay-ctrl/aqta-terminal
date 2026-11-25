import { cached, failure, getJson } from "@/server/cache";
import { GECKO, geckoHeaders } from "@/server/sources";

/** Semua sektor/kategori kripto dengan market cap, volume, dan perubahan 24 jam. Cache 10 menit. */
export const dynamic = "force-dynamic";

export interface CategoryRow {
  id: string;
  name: string;
  mcap: number | null;
  ch24h: number | null;
  volume: number | null;
  top: string[];
}
export interface CategoriesData {
  at: number;
  stale: boolean;
  rows: CategoryRow[];
}

export async function GET() {
  try {
    const { value, at, stale } = await cached("categories", 600_000, async () => {
      const rows = await getJson<
        {
          id: string;
          name: string;
          market_cap: number | null;
          market_cap_change_24h: number | null;
          volume_24h: number | null;
          top_3_coins: string[];
        }[]
      >(`${GECKO}/coins/categories?order=market_cap_desc`, { headers: geckoHeaders() });
      return rows
        .filter((r) => r.market_cap && r.market_cap > 0)
        .map((r) => ({
          id: r.id,
          name: r.name,
          mcap: r.market_cap,
          ch24h: r.market_cap_change_24h,
          volume: r.volume_24h,
          top: r.top_3_coins ?? [],
        }));
    });
    return Response.json({ rows: value, at, stale } satisfies CategoriesData);
  } catch (error) {
    return failure(error);
  }
}
