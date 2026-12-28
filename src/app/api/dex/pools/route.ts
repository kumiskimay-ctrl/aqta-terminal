import type { NextRequest } from "next/server";
import { cached, failure, peekFresh } from "@/server/cache";
import { getJson } from "@/server/cache";
import type { DexPair } from "@/server/dex";
import { GT_NETWORKS, gt, toPoolRows, type GtIncluded, type GtPool, type PoolRow } from "@/server/gecko-terminal";

/**
 * Daftar pool DEX ala Uniswap/fomo/DexScreener dari GeckoTerminal.
 * kind: trending | new | top (volume 24j). net: all atau id jaringan GeckoTerminal. Cache 60 detik.
 */
export const dynamic = "force-dynamic";

export interface PoolsData {
  at: number;
  stale: boolean;
  kind: string;
  network: string;
  pools: PoolRow[];
  /** "cadangan" bila sumber utama sedang tidak bisa dijangkau dan daftar disusun dari sumber kedua. */
  source?: "utama" | "cadangan";
}

const KINDS = ["trending", "new", "top"] as const;
export type Kind = (typeof KINDS)[number];
export const poolKey = (kind: string, network: string) => `dexpools:${kind}:${network}`;
const SHARED_MAX_AGE = 40 * 60_000;
const SHARED_FRESH = 10 * 60_000;

const DS_CHAIN: Record<string, { id: string; seeds: string[] }> = {
  all: { id: "", seeds: ["SOL", "WETH", "WBNB", "USDC"] },
  solana: { id: "solana", seeds: ["SOL", "USDC", "USDT"] },
  eth: { id: "ethereum", seeds: ["WETH", "USDC", "USDT"] },
  base: { id: "base", seeds: ["WETH", "USDC", "cbBTC"] },
  bsc: { id: "bsc", seeds: ["WBNB", "USDT", "USDC"] },
  arbitrum: { id: "arbitrum", seeds: ["WETH", "USDC", "USDT"] },
  ton: { id: "ton", seeds: ["TON", "USDT"] },
  tron: { id: "tron", seeds: ["TRX", "USDT"] },
  polygon_pos: { id: "polygon", seeds: ["WPOL", "USDC", "USDT"] },
  avax: { id: "avalanche", seeds: ["WAVAX", "USDC", "USDT"] },
  "sui-network": { id: "sui", seeds: ["SUI", "USDC"] },
  hyperevm: { id: "hyperevm", seeds: ["HYPE", "USDC"] },
};

/** Sumber kedua (DexScreener, gratis): dipakai hanya bila sumber utama gagal dan belum ada salinan tersimpan. Cakupan lebih sempit. */
async function loadFallback(kind: Kind, network: string): Promise<PoolRow[]> {
  const c = DS_CHAIN[network] ?? DS_CHAIN.all;
  const res = await Promise.allSettled(c.seeds.map((q) => getJson<{ pairs?: DexPair[] }>(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(q)}`)));
  const seen = new Set<string>();
  const pairs = res
    .flatMap((r) => (r.status === "fulfilled" ? (r.value.pairs ?? []) : []))
    .filter((p) => (!c.id || p.chainId === c.id) && p.priceUsd && !seen.has(`${p.chainId}:${p.pairAddress}`) && (seen.add(`${p.chainId}:${p.pairAddress}`), true));
  const back: Record<string, string> = Object.fromEntries(Object.entries(DS_CHAIN).map(([k, v]) => [v.id, k]));
  let rows: PoolRow[] = pairs.map((p) => ({
    id: `${back[p.chainId] ?? p.chainId}_${p.pairAddress}`,
    network: back[p.chainId] ?? p.chainId,
    address: p.pairAddress,
    name: `${p.baseToken.symbol} / ${p.quoteToken.symbol}`,
    dex: p.dexId,
    base: { symbol: p.baseToken.symbol, name: p.baseToken.name, address: p.baseToken.address, image: p.info?.imageUrl ?? null, geckoId: null },
    quote: p.quoteToken.symbol,
    price: Number(p.priceUsd),
    fdv: p.fdv ?? null,
    mcap: p.marketCap ?? null,
    liquidity: p.liquidity?.usd ?? null,
    vol1h: p.volume?.h1 ?? null,
    vol24h: p.volume?.h24 ?? null,
    ch5m: p.priceChange?.m5 ?? null,
    ch1h: p.priceChange?.h1 ?? null,
    ch6h: p.priceChange?.h6 ?? null,
    ch24h: p.priceChange?.h24 ?? null,
    buys24h: p.txns?.h24?.buys ?? 0,
    sells24h: p.txns?.h24?.sells ?? 0,
    buyers24h: null,
    sellers24h: null,
    createdAt: p.pairCreatedAt ?? null,
  }));
  if (kind === "new") rows = rows.filter((r) => r.createdAt != null).sort((a, b) => b.createdAt! - a.createdAt!);
  else if (kind === "trending") rows.sort((a, b) => (b.vol1h ?? 0) - (a.vol1h ?? 0));
  else rows.sort((a, b) => (b.vol24h ?? 0) - (a.vol24h ?? 0));
  return rows.slice(0, 40);
}

/** Ambil dua halaman pool dari GeckoTerminal (dipakai permintaan langsung dan penyegar terjadwal). */
export async function loadPools(kind: Kind, network: string): Promise<{ pools: PoolRow[] }> {
  const base = network === "all" ? "/networks" : `/networks/${network}`;
  const path = kind === "trending" ? `${base}/trending_pools` : kind === "new" ? `${base}/new_pools` : `${base}/pools`;
  const extra = kind === "top" ? "&sort=h24_volume_usd_desc" : kind === "trending" ? "&duration=24h" : "";
  const pages = await Promise.allSettled(
    [1, 2].map((page) => gt<{ data: GtPool[]; included?: GtIncluded[] }>(`${path}?include=base_token,quote_token,dex&page=${page}${extra}`)),
  );
  const ok = pages.flatMap((p) => (p.status === "fulfilled" ? [p.value] : []));
  if (!ok.length) throw new Error("Daftar pool belum bisa dimuat. Coba lagi sebentar lagi");
  const seen = new Set<string>();
  const pools = ok.flatMap((p) => toPoolRows(p.data, p.included)).filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
  return { pools };
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const kind = (KINDS.find((k) => k === sp.get("kind")) ?? "trending") as Kind;
  const network = GT_NETWORKS.some(([id]) => id === sp.get("net")) ? (sp.get("net") as string) : "all";
  if (kind === "top" && network === "all") return Response.json({ error: "Pilih satu chain untuk pool volume teratas" }, { status: 400 });
  try {
    // Daftar disegarkan berkala oleh penjadwal ke Redis; pengguna langsung dilayani dari sana tanpa menunggu sumber gratis.
    const shared = await peekFresh<{ pools: PoolRow[] }>(poolKey(kind, network), SHARED_MAX_AGE);
    if (shared) return Response.json({ ...shared.value, kind, network, at: shared.at, stale: Date.now() - shared.at > SHARED_FRESH, source: "utama" } satisfies PoolsData);
    try {
      const { value, at, stale } = await cached(poolKey(kind, network), 120_000, () => loadPools(kind, network));
      return Response.json({ ...value, kind, network, at, stale, source: "utama" } satisfies PoolsData);
    } catch (primary) {
      const pools = await loadFallback(kind, network).catch(() => []);
      if (!pools.length) throw primary;
      return Response.json({ pools, kind, network, at: Date.now(), stale: false, source: "cadangan" } satisfies PoolsData);
    }
  } catch (error) {
    return failure(error);
  }
}
