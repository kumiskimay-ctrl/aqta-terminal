import type { NextRequest } from "next/server";
import { cached, failure, getJson } from "@/server/cache";
import type { DexPair } from "@/server/dex";

/** Cari pair DEX di semua chain (nama, simbol, alamat token/pair) via DexScreener. Cache 60 detik. */
export const dynamic = "force-dynamic";

export interface SearchPair {
  chain: string;
  dex: string;
  pair: string;
  url: string;
  base: { symbol: string; name: string; address: string };
  quote: string;
  image: string | null;
  price: number | null;
  liquidity: number | null;
  fdv: number | null;
  mcap: number | null;
  vol24h: number | null;
  ch1h: number | null;
  ch24h: number | null;
  buys24h: number;
  sells24h: number;
  createdAt: number | null;
}
export interface DexSearchData {
  at: number;
  stale: boolean;
  pairs: SearchPair[];
}

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return Response.json({ error: "Ketik minimal 2 karakter" }, { status: 400 });
  try {
    const { value, at, stale } = await cached(`dexsearch:${q.toLowerCase()}`, 60_000, async () => {
      const r = await getJson<{ pairs: DexPair[] | null }>(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(q)}`);
      const pairs: SearchPair[] = (r.pairs ?? []).map((p) => ({
        chain: p.chainId,
        dex: p.dexId,
        pair: p.pairAddress,
        url: p.url,
        base: p.baseToken,
        quote: p.quoteToken.symbol,
        image: p.info?.imageUrl ?? null,
        price: p.priceUsd ? Number(p.priceUsd) : null,
        liquidity: p.liquidity?.usd ?? null,
        fdv: p.fdv ?? null,
        mcap: p.marketCap ?? null,
        vol24h: p.volume?.h24 ?? null,
        ch1h: p.priceChange?.h1 ?? null,
        ch24h: p.priceChange?.h24 ?? null,
        buys24h: p.txns?.h24.buys ?? 0,
        sells24h: p.txns?.h24.sells ?? 0,
        createdAt: p.pairCreatedAt ?? null,
      }));
      pairs.sort((a, b) => (b.liquidity ?? 0) - (a.liquidity ?? 0));
      return { pairs };
    });
    return Response.json({ ...value, at, stale } satisfies DexSearchData);
  } catch (error) {
    return failure(error);
  }
}
