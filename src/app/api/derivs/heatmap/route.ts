import type { NextRequest } from "next/server";
import { cached, failure } from "@/server/cache";
import { EXCHANGES, MODELS, RANGES, liquidationHeatmap, type Exchange, type HeatmapResult, type ModelId, type RangeId } from "@/server/liqHeatmap";

/**
 * Heatmap likuidasi estimasi.
 * coin=BTC, range=12h|24h|48h|3d|1w|2w|1M|3M, model=1|2|3, mode=pair|coin, ex=okx|binance|bybit.
 * mode=coin menggabungkan semua bursa yang terjangkau. Cache 60 detik.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export type HeatmapData = HeatmapResult & { stale: boolean };

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const coin = (sp.get("coin") ?? "BTC").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 15) || "BTC";
  const pick = <T extends string>(v: string | null, table: Record<string, unknown>, fallback: T): T => (v && Object.hasOwn(table, v) ? (v as T) : fallback);
  const range = pick<RangeId>(sp.get("range"), RANGES, "24h");
  const model = pick<ModelId>(sp.get("model"), MODELS, "3");
  const ex = pick<Exchange>(sp.get("ex"), EXCHANGES, "okx");
  const exchanges: Exchange[] = sp.get("mode") === "coin" ? ["okx", "binance", "bybit"] : [ex];
  try {
    const { value, stale } = await cached(`heatmap:${coin}:${range}:${model}:${exchanges.join("+")}`, 60_000, () => liquidationHeatmap(coin, range, model, exchanges));
    return Response.json({ ...value, stale } satisfies HeatmapData);
  } catch (error) {
    return failure(error);
  }
}
