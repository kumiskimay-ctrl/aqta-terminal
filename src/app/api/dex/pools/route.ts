import type { NextRequest } from "next/server";
import { cached, failure } from "@/server/cache";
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
}

const KINDS = ["trending", "new", "top"] as const;
type Kind = (typeof KINDS)[number];

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const kind = (KINDS.find((k) => k === sp.get("kind")) ?? "trending") as Kind;
  const network = GT_NETWORKS.some(([id]) => id === sp.get("net")) ? (sp.get("net") as string) : "all";
  if (kind === "top" && network === "all") return Response.json({ error: "Pilih satu chain untuk pool volume teratas" }, { status: 400 });
  try {
    const { value, at, stale } = await cached(`dexpools:${kind}:${network}`, 60_000, async () => {
      const base = network === "all" ? "/networks" : `/networks/${network}`;
      const path =
        kind === "trending" ? `${base}/trending_pools` : kind === "new" ? `${base}/new_pools` : `${base}/pools`;
      const extra = kind === "top" ? "&sort=h24_volume_usd_desc" : kind === "trending" ? "&duration=24h" : "";
      const pages = await Promise.allSettled(
        [1, 2].map((page) => gt<{ data: GtPool[]; included?: GtIncluded[] }>(`${path}?include=base_token,quote_token,dex&page=${page}${extra}`)),
      );
      const ok = pages.flatMap((p) => (p.status === "fulfilled" ? [p.value] : []));
      if (!ok.length) throw new Error("GeckoTerminal tidak terjangkau (mungkin batas 30 panggilan/menit)");
      const seen = new Set<string>();
      const pools = ok
        .flatMap((p) => toPoolRows(p.data, p.included))
        .filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
      return { pools };
    });
    return Response.json({ ...value, kind, network, at, stale } satisfies PoolsData);
  } catch (error) {
    return failure(error);
  }
}
