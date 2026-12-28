import type { NextRequest } from "next/server";
import { runBacktest, type BtParams, type Strategy, type TfId } from "@/server/analysis";
import { failure } from "@/server/cache";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const STRATS: Strategy[] = ["ema_cross", "rsi_revert", "breakout", "combo"];
const TFS: TfId[] = ["15m", "1h", "4h", "1d"];
const clamp = (v: number, lo: number, hi: number, d: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

/** Backtest strategi sederhana pada candle historis nyata (maks. 1000 candle). */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const coin = (q.get("coin") ?? "BTC").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/USDT$/, "");
  const strategy = q.get("strategy") as Strategy;
  const tf = q.get("tf") as TfId;
  if (!/^[A-Z0-9]{1,15}$/.test(coin) || !STRATS.includes(strategy) || !TFS.includes(tf)) {
    return Response.json({ error: "Parameter tidak valid" }, { status: 400 });
  }
  const params: BtParams = {
    coin,
    tf,
    strategy,
    fast: Math.round(clamp(Number(q.get("fast")), 2, 100, 20)),
    slow: Math.round(clamp(Number(q.get("slow")), 3, 300, 50)),
    feePct: clamp(Number(q.get("fee")), 0, 1, 0.05),
    slipPct: clamp(Number(q.get("slip")), 0, 1, 0.02),
    allowShort: q.get("short") === "1",
    atrStop: clamp(Number(q.get("atrStop")), 0, 10, 0),
  };
  try {
    return Response.json(await runBacktest(params));
  } catch (e) {
    return failure(e);
  }
}
