import { getJson, settled } from "@/server/cache";
import { fearGreedLatest } from "@/server/fearGreed";
import { GECKO, geckoHeaders, rpc } from "@/server/sources";
import type { GlobalData } from "@/app/api/global/route";
import type { TrendingData } from "@/app/api/trending/route";
import type { CategoryRow } from "@/app/api/categories/route";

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


/** Pemuat data CoinGecko yang sama untuk semua pengguna. Dipanggil penjadwal (/api/cron/markets), bukan oleh pengguna. */

export const GLOBAL_KEY = "global";
export async function loadGlobal(): Promise<Omit<GlobalData, "at" | "stale">> {
    const [g, f, fee, gas] = await Promise.allSettled([
      getJson<{
        data: {
          total_market_cap: { usd: number };
          total_volume: { usd: number };
          market_cap_percentage: Record<string, number>;
          market_cap_change_percentage_24h_usd: number;
          active_cryptocurrencies: number;
        };
      }>(`${GECKO}/global`, { headers: geckoHeaders() }),
      fearGreedLatest(),
      getJson<{ halfHourFee: number }>("https://mempool.space/api/v1/fees/recommended"),
      rpc<string>("https://ethereum-rpc.publicnode.com", "eth_gasPrice"),
    ]);
    const d = settled(g)?.data;
    const fg = settled(f);
    const gp = settled(gas);
    if (!d && !fg) throw new Error("CoinGecko dan sumber Fear & Greed tidak terjangkau");
    return {
      mcap: d?.total_market_cap.usd ?? null,
      mcapCh24h: d?.market_cap_change_percentage_24h_usd ?? null,
      volume: d?.total_volume.usd ?? null,
      btcDom: d?.market_cap_percentage.btc ?? null,
      ethDom: d?.market_cap_percentage.eth ?? null,
      coins: d?.active_cryptocurrencies ?? null,
      fng: fg ? { value: fg.value, label: fg.label, source: fg.source } : null,
      btcFee: settled(fee)?.halfHourFee ?? null,
      ethGwei: gp ? Number(BigInt(gp)) / 1e9 : null,
    };
}

export const TRENDING_KEY = "trending";
export async function loadTrending(): Promise<Omit<TrendingData, "at" | "stale">> {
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
}

export const CATEGORIES_KEY = "categories";
export async function loadCategories(): Promise<CategoryRow[]> {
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
}
