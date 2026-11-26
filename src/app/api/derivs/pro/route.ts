import type { NextRequest } from "next/server";
import { cached, failure } from "@/server/cache";
import { PRO_TFS, proChart, type ProChartData, type ProTf } from "@/server/proChart";

/**
 * Data Supercharts: candle + delta futures/spot, OI candle, funding tertimbang OI, rasio long/short.
 * `only=bars` hanya mengembalikan candle (untuk simbol pembanding). Cache 30 detik.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export type ProResponse = ProChartData & { at: number; stale: boolean };

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const coin = (sp.get("coin") ?? "BTC").toUpperCase().replace(/USDT$/, "").replace(/[^A-Z0-9]/g, "").slice(0, 15) || "BTC";
  const tfRaw = sp.get("tf") ?? "";
  const tf: ProTf = (PRO_TFS as string[]).includes(tfRaw) ? (tfRaw as ProTf) : "1H";
  const prefer = sp.get("prefer") === "okx" ? "okx" : "binance";
  const only = sp.get("only") === "bars";
  try {
    const { value, at, stale } = await cached(`pro:${coin}:${tf}:${prefer}`, 30_000, () => proChart(coin, tf, prefer));
    const body: ProResponse = only
      ? { ...value, futDelta: [], spotDelta: [], oi: [], funding: [], longShort: [], at, stale }
      : { ...value, at, stale };
    return Response.json(body);
  } catch (error) {
    return failure(error);
  }
}
