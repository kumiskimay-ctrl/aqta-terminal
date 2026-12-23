import type { NextRequest } from "next/server";
import { loadLog } from "@/server/quant/log";

export const dynamic = "force-dynamic";

/** Riwayat hasil backtest yang pernah dijalankan (urut terbaru), dengan perubahan Sharpe terhadap uji sebelumnya. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const strategy = q.get("strategy") ?? undefined;
  const coin = q.get("coin")?.toUpperCase().replace(/USDT$/, "") || undefined;
  return Response.json({ rows: await loadLog({ strategy, coin }) });
}
