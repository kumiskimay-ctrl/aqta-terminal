import { getJson } from "./cache";
import { gt } from "./gecko-terminal";

/** Data DEX gratis dari DexScreener & GeckoTerminal. */

export interface DexPair {
  chainId: string;
  dexId: string;
  url: string;
  pairAddress: string;
  baseToken: { address: string; name: string; symbol: string };
  quoteToken: { symbol: string };
  priceUsd?: string;
  txns?: Record<"m5" | "h1" | "h6" | "h24", { buys: number; sells: number }>;
  volume?: Record<"m5" | "h1" | "h6" | "h24", number>;
  priceChange?: Partial<Record<"m5" | "h1" | "h6" | "h24", number>>;
  liquidity?: { usd?: number };
  fdv?: number;
  marketCap?: number;
  pairCreatedAt?: number;
  info?: { imageUrl?: string; websites?: { url: string }[]; socials?: { type: string; url: string }[] };
  boosts?: { active?: number };
}

export interface Signal {
  key: string;
  chain: string;
  dex: string;
  symbol: string;
  name: string;
  address: string;
  url: string;
  /** Alamat pool/pair (case asli) */
  pair: string;
  image: string | null;
  price: number | null;
  mcap: number | null;
  liquidity: number | null;
  vol5m: number | null;
  vol1h: number | null;
  vol24h: number | null;
  ch5m: number | null;
  ch1h: number | null;
  ch6h: number | null;
  ch24h: number | null;
  buys1h: number;
  sells1h: number;
  ageH: number | null;
  boosts: number;
  socials: { type: string; url: string }[];
  /** Skor potensi 0–100 */
  score: number;
  reasons: string[];
  risks: string[];
  sources: string[];
}

export function toSignal(p: DexPair, sources: string[], boostAmount = 0): Signal {
  const liq = p.liquidity?.usd ?? null;
  const v1 = p.volume?.h1 ?? null;
  const v24 = p.volume?.h24 ?? null;
  const buys = p.txns?.h1?.buys ?? 0;
  const sells = p.txns?.h1?.sells ?? 0;
  const ageH = p.pairCreatedAt ? (Date.now() - p.pairCreatedAt) / 3600_000 : null;
  const mcap = p.marketCap ?? p.fdv ?? null;
  const socials = [...(p.info?.socials ?? []), ...(p.info?.websites ?? []).map((w) => ({ type: "web", url: w.url }))];

  const reasons: string[] = [];
  const risks: string[] = [];
  let score = 0;

  // Momentum volume: volume 1 jam vs likuiditas.
  if (liq && v1) {
    const turn = v1 / liq;
    score += Math.min(25, turn * 12);
    if (turn > 1) reasons.push(`Volume 1j ${turn.toFixed(1)}× likuiditas`);
  }
  // Tekanan beli.
  if (buys + sells > 30) {
    const r = buys / Math.max(sells, 1);
    score += Math.min(15, Math.max(0, (r - 1) * 12));
    if (r > 1.4) reasons.push(`Pembeli ${r.toFixed(1)}× penjual (1j)`);
    if (r < 0.7) risks.push("Penjual mendominasi");
  }
  // Harga naik.
  const ch1 = p.priceChange?.h1 ?? 0;
  const ch6 = p.priceChange?.h6 ?? 0;
  score += Math.max(0, Math.min(15, ch1 / 4)) + Math.max(0, Math.min(10, ch6 / 10));
  if (ch1 > 20) reasons.push(`Naik ${ch1.toFixed(0)}% dalam 1 jam`);
  // Kesehatan likuiditas.
  if (liq != null) {
    if (liq >= 100_000) score += 10;
    else if (liq >= 30_000) score += 5;
    else risks.push("Likuiditas tipis (< $30K)");
  }
  if (mcap && liq && mcap / liq > 40) risks.push("Market cap jauh di atas likuiditas");
  // Umur: baru tapi bukan menit-menit pertama.
  if (ageH != null) {
    if (ageH < 1) risks.push("Pair < 1 jam (sangat berisiko)");
    else if (ageH < 72) {
      score += 8;
      reasons.push(`Pair baru (${ageH < 24 ? `${ageH.toFixed(0)} jam` : `${(ageH / 24).toFixed(1)} hari`})`);
    }
  }
  // Sosial & promosi.
  if (socials.some((s) => s.type === "twitter")) score += 4;
  else risks.push("Tanpa akun X/Twitter");
  if (socials.some((s) => s.type === "telegram")) score += 2;
  const boosts = boostAmount || p.boosts?.active || 0;
  if (boosts) {
    score += Math.min(6, boosts / 50);
    reasons.push(`Dipromosikan (${boosts} boost DexScreener)`);
  }
  if (sources.includes("trending")) {
    score += 5;
    reasons.push("Trending di GeckoTerminal");
  }

  return {
    key: `${p.chainId}:${p.baseToken.address}`,
    chain: p.chainId,
    dex: p.dexId,
    symbol: p.baseToken.symbol,
    name: p.baseToken.name,
    address: p.baseToken.address,
    url: p.url,
    pair: p.pairAddress,
    image: p.info?.imageUrl ?? null,
    price: p.priceUsd ? Number(p.priceUsd) : null,
    mcap,
    liquidity: liq,
    vol5m: p.volume?.m5 ?? null,
    vol1h: v1,
    vol24h: v24,
    ch5m: p.priceChange?.m5 ?? null,
    ch1h: p.priceChange?.h1 ?? null,
    ch6h: p.priceChange?.h6 ?? null,
    ch24h: p.priceChange?.h24 ?? null,
    buys1h: buys,
    sells1h: sells,
    ageH,
    boosts,
    socials,
    score: Math.round(Math.max(0, Math.min(100, score - risks.length * 6))),
    reasons,
    risks,
    sources,
  };
}

/** Ambil pair terbaik (likuiditas terbesar) untuk daftar token per chain, 30 per panggilan. */
export async function pairsFor(tokens: { chain: string; address: string }[]): Promise<DexPair[]> {
  const byChain = new Map<string, string[]>();
  for (const t of tokens) byChain.set(t.chain, [...(byChain.get(t.chain) ?? []), t.address]);
  const out: DexPair[] = [];
  await Promise.all(
    [...byChain].flatMap(([chain, addrs]) => {
      const chunks: string[][] = [];
      for (let i = 0; i < addrs.length; i += 30) chunks.push(addrs.slice(i, i + 30));
      return chunks.map(async (chunk) => {
        const pairs = await getJson<DexPair[]>(`https://api.dexscreener.com/tokens/v1/${chain}/${chunk.join(",")}`).catch(() => []);
        const best = new Map<string, DexPair>();
        for (const p of pairs) {
          const k = p.baseToken.address.toLowerCase();
          const cur = best.get(k);
          if (!cur || (p.liquidity?.usd ?? 0) > (cur.liquidity?.usd ?? 0)) best.set(k, p);
        }
        out.push(...best.values());
      });
    }),
  );
  return out;
}

const GT_NET: Record<string, string> = { solana: "solana", base: "base", bsc: "bsc", eth: "ethereum", arbitrum: "arbitrum", polygon_pos: "polygon", avax: "avalanche", "sui-network": "sui" };

/** Pool trending & baru di GeckoTerminal → daftar token (chain DexScreener + alamat). "all" = semua jaringan sekaligus. */
export async function geckoTerminalTokens(kind: "trending_pools" | "new_pools", nets = ["all"]) {
  const results = await Promise.allSettled(
    nets.map((net) =>
      gt<{ data: { id: string; relationships: { base_token: { data: { id: string } } } }[] }>(
        net === "all" ? `/networks/${kind}?page=1` : `/networks/${net}/${kind}?page=1`,
      ).then((d) =>
        d.data.map((p) => {
          const n = p.relationships.base_token.data.id.split("_")[0];
          return { chain: GT_NET[n] ?? n, address: p.relationships.base_token.data.id.split("_").slice(1).join("_") };
        }),
      ),
    ),
  );
  return results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
}
