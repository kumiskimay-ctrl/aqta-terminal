import type { NextRequest } from "next/server";
import { cached, failure } from "@/server/cache";
import { gt, toPoolRows, type GtIncluded, type GtPool, type PoolRow } from "@/server/gecko-terminal";
import { baseScore, finalize, security, type Alpha } from "@/server/alpha";

export const dynamic = "force-dynamic";
export interface AlphaData { at: number; stale: boolean; scanned: number; sources: number; tokens: Alpha[] }

const NETS = ["solana", "eth", "base", "bsc", "arbitrum", "polygon_pos", "avax"];

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("net") ?? "";
  const net = NETS.includes(q) ? q : "base";
  try {
    const { value, at, stale } = await cached(`dexalpha:${net}`, 180_000, async () => {
      const paths = ["new_pools?page=1", "new_pools?page=2", "pools?page=1", "pools?page=2", "pools?page=3", "trending_pools?page=1"];
      const res = await Promise.allSettled(
        paths.map((x) => gt<{ data: GtPool[]; included?: GtIncluded[] }>(`/networks/${net}/${x}&include=base_token,quote_token,dex`)),
      );
      const ok = res.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
      if (!ok.length) throw new Error("Data DEX belum bisa dimuat. Coba lagi sebentar lagi");
      const best = new Map<string, PoolRow>();
      for (const p of ok.flatMap((r) => toPoolRows(r.data, r.included))) {
        const cur = best.get(p.base.address);
        if (!cur || (p.liquidity ?? 0) > (cur.liquidity ?? 0)) best.set(p.base.address, p);
      }
      const small = [...best.values()].filter((p) => (p.liquidity ?? 0) >= 5_000 && (p.mcap ?? p.fdv ?? Infinity) <= 50e6);
      const pre = baseScore(small).sort((a, b) => finalize(b, null).score - finalize(a, null).score).slice(0, 20);
      const tokens: Alpha[] = [];
      // Berurutan agar tidak menabrak batas gratis GoPlus.
      for (const c of pre) tokens.push(finalize(c, await security(net, c.p.base.address)));
      tokens.sort((a, b) => b.score - (b.risk ?? 30) / 2 - (a.score - (a.risk ?? 30) / 2));
      return { scanned: best.size, sources: ok.length, tokens };
    });
    return Response.json({ ...value, at, stale } satisfies AlphaData);
  } catch (error) {
    return failure(error);
  }
}
