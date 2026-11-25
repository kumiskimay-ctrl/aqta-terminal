import type { DefiData } from "@/lib/types";
import { cached, failure, getJson, settled } from "@/server/cache";

/** DeFi dari DefiLlama (TVL, fees, DEX, stablecoin) dan GeckoTerminal (pool trending). Cache 5 menit. */
const LLAMA = "https://api.llama.fi";
const SLIM = "excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true";

interface Overview {
  total24h?: number;
  protocols: { name: string; category?: string; total24h?: number | null; total7d?: number | null; total30d?: number | null; change_1d?: number | null }[];
}
interface Protocol {
  name: string;
  slug: string;
  category?: string;
  tvl: number | null;
  change_1d?: number | null;
  change_7d?: number | null;
  chains?: string[];
}
interface Pools {
  data: {
    id: string;
    attributes: {
      name: string;
      base_token_price_usd: string | null;
      price_change_percentage?: { h24?: string };
      volume_usd?: { h24?: string };
      reserve_in_usd: string | null;
    };
    relationships?: { network?: { data?: { id: string } }; dex?: { data?: { id: string } } };
  }[];
}

export const dynamic = "force-dynamic";

const num = (v: string | null | undefined) => (v == null || v === "" ? null : Number(v));
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

async function load(): Promise<Omit<DefiData, "at" | "stale">> {
  const [chains, protocols, fees, revenue, dexs, stables, pools] = await Promise.allSettled([
    getJson<{ name: string; tvl: number }[]>(`${LLAMA}/v2/chains`),
    getJson<Protocol[]>(`${LLAMA}/protocols`),
    getJson<Overview>(`${LLAMA}/overview/fees?${SLIM}`),
    getJson<Overview>(`${LLAMA}/overview/fees?${SLIM}&dataType=dailyRevenue`),
    getJson<Overview>(`${LLAMA}/overview/dexs?${SLIM}`),
    getJson<{ peggedAssets: { name: string; symbol: string; price?: number | null; circulating?: { peggedUSD?: number } }[] }>(
      "https://stablecoins.llama.fi/stablecoins?includePrices=true",
    ),
    getJson<Pools>("https://api.geckoterminal.com/api/v2/networks/trending_pools"),
  ]);
  const c = settled(chains);
  const p = settled(protocols);
  const f = settled(fees);
  const r = settled(revenue);
  const d = settled(dexs);
  const s = settled(stables);
  const g = settled(pools);
  if (!c && !p && !f && !d) throw new Error("DefiLlama tidak terjangkau");

  const rev = new Map((r?.protocols ?? []).map((x) => [x.name, x.total24h ?? null]));
  const stableRows = (s?.peggedAssets ?? [])
    .map((x) => ({ symbol: x.symbol, name: x.name, supply: x.circulating?.peggedUSD ?? 0, price: x.price ?? null }))
    .sort((a, b) => b.supply - a.supply);
  const failed = [
    [c, "TVL chain"],
    [p, "protokol"],
    [f, "fees"],
    [d, "DEX"],
    [s, "stablecoin"],
    [g, "pool trending"],
  ]
    .filter(([ok]) => !ok)
    .map(([, name]) => name as string);

  return {
    failed,
    totals: {
      tvl: c ? sum(c.map((x) => x.tvl)) : null,
      stables: s ? sum(stableRows.map((x) => x.supply)) : null,
      dex24h: d?.total24h ?? null,
      fees24h: f?.total24h ?? null,
    },
    chains: (c ?? []).sort((a, b) => b.tvl - a.tvl).slice(0, 40).map(({ name, tvl }) => ({ name, tvl })),
    protocols: (p ?? [])
      .filter((x) => x.category !== "CEX" && (x.tvl ?? 0) > 0)
      .sort((a, b) => (b.tvl ?? 0) - (a.tvl ?? 0))
      .slice(0, 100)
      .map((x) => ({
        name: x.name,
        slug: x.slug,
        category: x.category ?? "",
        tvl: x.tvl ?? 0,
        ch1d: x.change_1d ?? null,
        ch7d: x.change_7d ?? null,
        chains: x.chains?.length ?? 0,
      })),
    fees: (f?.protocols ?? [])
      .filter((x) => (x.total24h ?? 0) > 0)
      .sort((a, b) => (b.total24h ?? 0) - (a.total24h ?? 0))
      .slice(0, 60)
      .map((x) => ({
        name: x.name,
        category: x.category ?? "",
        fees24h: x.total24h ?? 0,
        fees7d: x.total7d ?? null,
        fees30d: x.total30d ?? null,
        rev24h: rev.get(x.name) ?? null,
      })),
    dexs: (d?.protocols ?? [])
      .filter((x) => (x.total24h ?? 0) > 0)
      .sort((a, b) => (b.total24h ?? 0) - (a.total24h ?? 0))
      .slice(0, 40)
      .map((x) => ({ name: x.name, vol24h: x.total24h ?? 0, vol7d: x.total7d ?? null, ch1d: x.change_1d ?? null })),
    stables: stableRows.slice(0, 15),
    pools: (g?.data ?? []).map((x) => ({
      id: x.id,
      name: x.attributes.name,
      network: x.relationships?.network?.data?.id ?? "",
      dex: x.relationships?.dex?.data?.id ?? "",
      price: num(x.attributes.base_token_price_usd),
      ch24h: num(x.attributes.price_change_percentage?.h24),
      vol24h: num(x.attributes.volume_usd?.h24),
      liquidity: num(x.attributes.reserve_in_usd),
    })),
  };
}

export async function GET() {
  try {
    const { value, at, stale } = await cached("defi", 5 * 60_000, load);
    return Response.json({ ...value, at, stale } satisfies DefiData);
  } catch (error) {
    return failure(error);
  }
}
