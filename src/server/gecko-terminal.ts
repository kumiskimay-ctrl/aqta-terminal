import { getJson } from "./cache";

/** GeckoTerminal API publik (gratis, ±30 panggilan/menit): pool DEX di 100+ chain. */
export const GT = "https://api.geckoterminal.com/api/v2";

export const GT_NETWORKS: [string, string][] = [
  ["all", "Semua chain"],
  ["solana", "Solana"],
  ["eth", "Ethereum"],
  ["base", "Base"],
  ["bsc", "BNB Chain"],
  ["arbitrum", "Arbitrum"],
  ["ton", "TON"],
  ["tron", "Tron"],
  ["polygon_pos", "Polygon"],
  ["avax", "Avalanche"],
  ["sui-network", "Sui"],
  ["hyperevm", "HyperEVM"],
];

export const NET_LABEL: Record<string, string> = Object.fromEntries(GT_NETWORKS);

interface Window<T> {
  m5?: T;
  m15?: T;
  m30?: T;
  h1?: T;
  h6?: T;
  h24?: T;
}
interface Tx {
  buys: number;
  sells: number;
  buyers?: number;
  sellers?: number;
}
export interface GtPool {
  id: string;
  attributes: {
    address: string;
    name: string;
    pool_created_at: string | null;
    base_token_price_usd: string | null;
    fdv_usd: string | null;
    market_cap_usd: string | null;
    reserve_in_usd: string | null;
    price_change_percentage: Window<string>;
    transactions: Window<Tx>;
    volume_usd: Window<string>;
  };
  relationships: {
    base_token: { data: { id: string } };
    quote_token: { data: { id: string } };
    dex: { data: { id: string } };
    network?: { data: { id: string } };
  };
}
export interface GtIncluded {
  id: string;
  type: string;
  attributes: { name?: string; symbol?: string; image_url?: string | null; address?: string; coingecko_coin_id?: string | null };
}

export interface PoolRow {
  id: string;
  network: string;
  address: string;
  name: string;
  dex: string;
  base: { symbol: string; name: string; address: string; image: string | null; geckoId: string | null };
  quote: string;
  price: number | null;
  fdv: number | null;
  mcap: number | null;
  liquidity: number | null;
  vol1h: number | null;
  vol24h: number | null;
  ch5m: number | null;
  ch1h: number | null;
  ch6h: number | null;
  ch24h: number | null;
  buys24h: number;
  sells24h: number;
  buyers24h: number | null;
  sellers24h: number | null;
  createdAt: number | null;
}

const num = (v: string | null | undefined) => (v == null || v === "" ? null : Number(v));

export function toPoolRows(data: GtPool[], included: GtIncluded[] = []): PoolRow[] {
  const inc = new Map(included.map((i) => [i.id, i]));
  return data.map((p) => {
    const a = p.attributes;
    const baseId = p.relationships.base_token.data.id;
    const net = p.relationships.network?.data.id ?? p.id.split("_")[0];
    const b = inc.get(baseId)?.attributes;
    const q = inc.get(p.relationships.quote_token.data.id)?.attributes;
    const dex = inc.get(p.relationships.dex.data.id)?.attributes.name ?? p.relationships.dex.data.id;
    const [bs, qs] = a.name.split(" / ");
    const t = a.transactions.h24;
    return {
      id: p.id,
      network: net,
      address: a.address,
      name: a.name,
      dex,
      base: {
        symbol: b?.symbol ?? bs ?? "?",
        name: b?.name ?? bs ?? "?",
        address: b?.address ?? baseId.split("_").slice(1).join("_"),
        image: b?.image_url && !b.image_url.includes("missing") ? b.image_url : null,
        geckoId: b?.coingecko_coin_id ?? null,
      },
      quote: q?.symbol ?? (qs?.split(" ")[0] ?? "?"),
      price: num(a.base_token_price_usd),
      fdv: num(a.fdv_usd),
      mcap: num(a.market_cap_usd),
      liquidity: num(a.reserve_in_usd),
      vol1h: num(a.volume_usd.h1),
      vol24h: num(a.volume_usd.h24),
      ch5m: num(a.price_change_percentage.m5),
      ch1h: num(a.price_change_percentage.h1),
      ch6h: num(a.price_change_percentage.h6),
      ch24h: num(a.price_change_percentage.h24),
      buys24h: t?.buys ?? 0,
      sells24h: t?.sells ?? 0,
      buyers24h: t?.buyers ?? null,
      sellers24h: t?.sellers ?? null,
      createdAt: a.pool_created_at ? Date.parse(a.pool_created_at) : null,
    };
  });
}

/** Batas gratis GeckoTerminal ±30 panggilan/menit: antrekan panggilan dan coba ulang sekali bila 429. */
const LIMIT = 26;
const calls: number[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function slot() {
  for (;;) {
    const now = Date.now();
    while (calls.length && now - calls[0] > 60_000) calls.shift();
    if (calls.length < LIMIT) {
      calls.push(now);
      return;
    }
    const wait = 60_000 - (now - calls[0]) + 50;
    if (wait > 8_000) throw new Error("Batas gratis GeckoTerminal tercapai, coba lagi sebentar");
    await sleep(wait);
  }
}

export async function gt<T>(path: string): Promise<T> {
  await slot();
  try {
    return await getJson<T>(`${GT}${path}`, { headers: { accept: "application/json;version=20230302" } });
  } catch (error) {
    if (!String(error).includes("429")) throw error;
    await sleep(2_500);
    await slot();
    return getJson<T>(`${GT}${path}`, { headers: { accept: "application/json;version=20230302" } });
  }
}
