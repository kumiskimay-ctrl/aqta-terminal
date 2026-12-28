import { cached, failure, getJson } from "@/server/cache";
import { geckoTerminalTokens, pairsFor, toSignal, type Signal } from "@/server/dex";

/**
 * Radar memecoin: gabungan token yang di-boost & profil baru DexScreener, serta pool trending & baru GeckoTerminal.
 * Tiap token diberi skor potensi (momentum volume, tekanan beli, kenaikan harga, likuiditas, umur, sosial) dan daftar risiko.
 * Cache 60 detik.
 */
export const dynamic = "force-dynamic";

export interface MemesData {
  at: number;
  stale: boolean;
  signals: Signal[];
}

const STABLE = /^(USDT|USDC|DAI|WETH|WBTC|SOL|WSOL|ETH|BNB|WBNB|cbBTC|USDe|FDUSD)$/i;

export async function GET() {
  try {
    const { value, at, stale } = await cached("memes", 60_000, async () => {
      const [boostTop, boostLatest, profiles, trending, fresh] = await Promise.allSettled([
        getJson<{ chainId: string; tokenAddress: string; totalAmount?: number }[]>("https://api.dexscreener.com/token-boosts/top/v1"),
        getJson<{ chainId: string; tokenAddress: string; totalAmount?: number }[]>("https://api.dexscreener.com/token-boosts/latest/v1"),
        getJson<{ chainId: string; tokenAddress: string }[]>("https://api.dexscreener.com/token-profiles/latest/v1"),
        geckoTerminalTokens("trending_pools", ["all", "solana"]),
        geckoTerminalTokens("new_pools", ["solana", "base"]),
      ]);
      const src = new Map<string, { chain: string; address: string; sources: Set<string>; boost: number }>();
      const add = (chain: string, address: string, source: string, boost = 0) => {
        const k = `${chain}:${address.toLowerCase()}`;
        const e = src.get(k) ?? { chain, address, sources: new Set<string>(), boost: 0 };
        e.sources.add(source);
        e.boost = Math.max(e.boost, boost);
        src.set(k, e);
      };
      if (boostTop.status === "fulfilled") boostTop.value.forEach((b) => add(b.chainId, b.tokenAddress, "boost", b.totalAmount ?? 0));
      if (boostLatest.status === "fulfilled") boostLatest.value.forEach((b) => add(b.chainId, b.tokenAddress, "boost", b.totalAmount ?? 0));
      if (profiles.status === "fulfilled") profiles.value.forEach((p) => add(p.chainId, p.tokenAddress, "profil baru"));
      if (trending.status === "fulfilled") trending.value.forEach((t) => add(t.chain, t.address, "trending"));
      if (fresh.status === "fulfilled") fresh.value.forEach((t) => add(t.chain, t.address, "pool baru"));
      if (!src.size) throw new Error("Data memecoin belum bisa dimuat. Coba lagi sebentar lagi");

      const list = [...src.values()].slice(0, 240);
      const pairs = await pairsFor(list);
      const signals = pairs
        .filter((p) => !STABLE.test(p.baseToken.symbol) && (p.liquidity?.usd ?? 0) > 3000)
        .map((p) => {
          const e = src.get(`${p.chainId}:${p.baseToken.address.toLowerCase()}`);
          return toSignal(p, e ? [...e.sources] : [], e?.boost ?? 0);
        })
        .sort((a, b) => b.score - a.score);
      return { signals };
    });
    return Response.json({ ...value, at, stale } satisfies MemesData);
  } catch (error) {
    return failure(error);
  }
}
