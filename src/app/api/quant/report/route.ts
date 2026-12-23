import type { NextRequest } from "next/server";
import { failure } from "@/server/cache";
import { logReport } from "@/server/quant/log";
import { quantReport, type StrategyId } from "@/server/quant/report";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const STRATS: StrategyId[] = ["tsmom", "xsmom", "rotation", "pairs", "carry", "cvd"];
const num = (v: string | null, d: number, lo: number, hi: number) => {
  const x = Number(v);
  return Number.isFinite(x) && v !== null && v !== "" ? Math.min(hi, Math.max(lo, x)) : d;
};

/** Laporan backtest kuantitatif lengkap: walk-forward, purged CV, Monte Carlo, DSR, sensitivitas, ablation. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const strategy = q.get("strategy") as StrategyId;
  const coin = (q.get("coin") ?? "BTC").toUpperCase().replace(/USDT$/, "");
  const coinB = (q.get("coinB") ?? "ETH").toUpperCase().replace(/USDT$/, "");
  if (!STRATS.includes(strategy) || !/^[A-Z0-9]{1,15}$/.test(coin) || !/^[A-Z0-9]{1,15}$/.test(coinB)) return Response.json({ error: "Parameter tidak valid" }, { status: 400 });
  try {
    const report = await quantReport({ strategy, coin, coinB, feeBps: num(q.get("fee"), 5, 0, 50), slipBps: num(q.get("slip"), 2, 0, 50) });
    await logReport(report);
    return Response.json(report);
  } catch (e) {
    return failure(e);
  }
}
