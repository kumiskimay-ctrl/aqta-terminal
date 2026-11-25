import { cached, failure, getJson } from "@/server/cache";

/** Peluang yield DefiLlama: 800 pool dengan TVL ≥ $1M, APY > 0, bukan outlier. Cache 30 menit. */
export const dynamic = "force-dynamic";

export interface YieldRow {
  pool: string;
  chain: string;
  project: string;
  symbol: string;
  tvl: number;
  apy: number;
  apyBase: number | null;
  apyReward: number | null;
  apy30d: number | null;
  stable: boolean;
  il: string;
  exposure: string;
  prediction: string | null;
}
export interface YieldData {
  at: number;
  stale: boolean;
  rows: YieldRow[];
}

export async function GET() {
  try {
    const { value, at, stale } = await cached("defi:yields", 1800_000, async () => {
      const d = await getJson<{
        data: {
          pool: string;
          chain: string;
          project: string;
          symbol: string;
          tvlUsd: number;
          apy: number | null;
          apyBase: number | null;
          apyReward: number | null;
          apyMean30d: number | null;
          stablecoin: boolean;
          ilRisk: string;
          exposure: string;
          outlier: boolean;
          predictions?: { predictedClass?: string };
        }[];
      }>("https://yields.llama.fi/pools");
      return d.data
        .filter((p) => p.tvlUsd >= 1e6 && (p.apy ?? 0) > 0 && !p.outlier && (p.apy ?? 0) < 500)
        .sort((a, b) => b.tvlUsd - a.tvlUsd)
        .slice(0, 800)
        .map((p) => ({
          pool: p.pool,
          chain: p.chain,
          project: p.project,
          symbol: p.symbol,
          tvl: p.tvlUsd,
          apy: p.apy ?? 0,
          apyBase: p.apyBase,
          apyReward: p.apyReward,
          apy30d: p.apyMean30d,
          stable: p.stablecoin,
          il: p.ilRisk,
          exposure: p.exposure,
          prediction: p.predictions?.predictedClass ?? null,
        }));
    });
    return Response.json({ rows: value, at, stale } satisfies YieldData);
  } catch (error) {
    return failure(error);
  }
}
