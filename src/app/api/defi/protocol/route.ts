import type { NextRequest } from "next/server";
import { cached, failure, getJson } from "@/server/cache";

/** Detail satu protokol: TVL historis per chain, fees & revenue harian, info dasar. DefiLlama, cache 10 menit. */
export const dynamic = "force-dynamic";

export interface ProtocolDetail {
  at: number;
  stale: boolean;
  name: string;
  logo: string | null;
  url: string | null;
  twitter: string | null;
  description: string;
  category: string | null;
  mcap: number | null;
  chains: { name: string; tvl: number }[];
  tvl: [number, number][];
  fees: [number, number][];
  revenue: [number, number][];
  fees30d: number | null;
  revenue30d: number | null;
  audits: string[];
}

interface Raw {
  name: string;
  logo?: string;
  url?: string;
  twitter?: string;
  description?: string;
  category?: string;
  mcap?: number | null;
  tvl?: { date: number; totalLiquidityUSD: number }[];
  currentChainTvls?: Record<string, number>;
  audit_links?: string[];
}

export async function GET(req: NextRequest) {
  const slug = (req.nextUrl.searchParams.get("slug") ?? "").toLowerCase().replace(/[^a-z0-9.-]/g, "");
  if (!slug) return Response.json({ error: "slug kosong" }, { status: 400 });
  try {
    const { value, at, stale } = await cached(`defi:p:${slug}`, 600_000, async () => {
      const [p, fees, rev] = await Promise.allSettled([
        getJson<Raw>(`https://api.llama.fi/protocol/${slug}`),
        getJson<{ totalDataChart?: [number, number][]; total30d?: number }>(`https://api.llama.fi/summary/fees/${slug}?dataType=dailyFees`),
        getJson<{ totalDataChart?: [number, number][]; total30d?: number }>(`https://api.llama.fi/summary/fees/${slug}?dataType=dailyRevenue`),
      ]);
      if (p.status === "rejected") throw p.reason;
      const d = p.value;
      const f = fees.status === "fulfilled" ? fees.value : null;
      const r = rev.status === "fulfilled" ? rev.value : null;
      const chains = Object.entries(d.currentChainTvls ?? {})
        .filter(([k]) => !k.includes("-") && !["borrowed", "staking", "pool2", "vesting", "treasury"].includes(k))
        .map(([name, tvl]) => ({ name, tvl }))
        .sort((a, b) => b.tvl - a.tvl);
      return {
        name: d.name,
        logo: d.logo ?? null,
        url: d.url ?? null,
        twitter: d.twitter ?? null,
        description: d.description ?? "",
        category: d.category ?? null,
        mcap: d.mcap ?? null,
        chains,
        tvl: (d.tvl ?? []).map((x) => [x.date, x.totalLiquidityUSD] as [number, number]),
        fees: f?.totalDataChart ?? [],
        revenue: r?.totalDataChart ?? [],
        fees30d: f?.total30d ?? null,
        revenue30d: r?.total30d ?? null,
        audits: d.audit_links ?? [],
      };
    });
    return Response.json({ ...value, at, stale } satisfies ProtocolDetail);
  } catch (error) {
    return failure(error);
  }
}
