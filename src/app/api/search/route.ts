import type { NextRequest } from "next/server";
import { cached, failure, getJson } from "@/server/cache";
import { GECKO, geckoHeaders } from "@/server/sources";

/** Cari di SEMUA koin CoinGecko (±17 ribu), bukan hanya 300 teratas. Cache 10 menit per kata kunci. */
export const dynamic = "force-dynamic";

export interface SearchCoin {
  id: string;
  symbol: string;
  name: string;
  rank: number | null;
  thumb: string;
}

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().toLowerCase().slice(0, 40);
  if (q.length < 2) return Response.json({ coins: [] });
  try {
    const { value } = await cached(`search:${q}`, 600_000, async () => {
      const data = await getJson<{
        coins: { id: string; symbol: string; name: string; market_cap_rank: number | null; thumb: string }[];
      }>(`${GECKO}/search?query=${encodeURIComponent(q)}`, { headers: geckoHeaders() });
      return data.coins.slice(0, 25).map(
        (c): SearchCoin => ({ id: c.id, symbol: c.symbol, name: c.name, rank: c.market_cap_rank, thumb: c.thumb }),
      );
    });
    return Response.json({ coins: value });
  } catch (error) {
    return failure(error);
  }
}
