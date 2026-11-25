import type { MarketRow, MarketsData } from "@/lib/types";
import { cached, failure, getJson } from "@/server/cache";
import { GECKO, geckoHeaders } from "@/server/sources";

/** 300 kripto teratas (2 halaman x 150) dari CoinGecko, dengan sparkline 7 hari. Cache 90 detik. */
const PAGE = (n: number) =>
  `${GECKO}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=150&page=${n}&sparkline=true&price_change_percentage=1h,24h,7d,30d,1y`;

interface Raw {
  id: string;
  symbol: string;
  name: string;
  image: string;
  market_cap_rank: number | null;
  current_price: number | null;
  price_change_percentage_1h_in_currency?: number | null;
  price_change_percentage_24h_in_currency?: number | null;
  price_change_percentage_24h?: number | null;
  price_change_percentage_7d_in_currency?: number | null;
  price_change_percentage_30d_in_currency?: number | null;
  price_change_percentage_1y_in_currency?: number | null;
  total_volume: number | null;
  market_cap: number | null;
  fully_diluted_valuation: number | null;
  circulating_supply: number | null;
  max_supply: number | null;
  ath: number | null;
  ath_change_percentage: number | null;
  sparkline_in_7d?: { price: number[] };
}

/** Kurangi titik sparkline (168 per jam) menjadi ~42 agar respons ringan. */
function thin(values: number[] | undefined): number[] {
  if (!values?.length) return [];
  return values.filter((_, i) => i % 4 === 0 || i === values.length - 1).map((v) => Number(v.toPrecision(6)));
}

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { value, at, stale } = await cached("markets300", 90_000, async () => {
      const headers = geckoHeaders();
      const [a, b] = await Promise.allSettled([getJson<Raw[]>(PAGE(1), { headers }), getJson<Raw[]>(PAGE(2), { headers })]);
      if (a.status === "rejected") throw a.reason;
      const rows = [...a.value, ...(b.status === "fulfilled" ? b.value : [])];
      return rows.map(
        (r): MarketRow => ({
          id: r.id,
          symbol: r.symbol,
          name: r.name,
          image: r.image,
          rank: r.market_cap_rank,
          price: r.current_price,
          ch1h: r.price_change_percentage_1h_in_currency ?? null,
          ch24h: r.price_change_percentage_24h_in_currency ?? r.price_change_percentage_24h ?? null,
          ch7d: r.price_change_percentage_7d_in_currency ?? null,
          ch30d: r.price_change_percentage_30d_in_currency ?? null,
          ch1y: r.price_change_percentage_1y_in_currency ?? null,
          volume: r.total_volume,
          mcap: r.market_cap,
          fdv: r.fully_diluted_valuation,
          circulating: r.circulating_supply,
          maxSupply: r.max_supply,
          ath: r.ath,
          athChange: r.ath_change_percentage,
          spark: thin(r.sparkline_in_7d?.price),
        }),
      );
    });
    return Response.json({ coins: value, at, stale } satisfies MarketsData);
  } catch (error) {
    return failure(error);
  }
}
