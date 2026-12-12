import type { NextRequest } from "next/server";
import { quantReport } from "@/server/quant";
import { cached, failure } from "@/server/cache";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Quant Research: model multi-faktor tervalidasi walk-forward. Cache 5 menit. */
export async function GET(req: NextRequest) {
  const coin = (req.nextUrl.searchParams.get("coin") ?? "BTC").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/USDT$/, "");
  if (!/^[A-Z0-9]{1,15}$/.test(coin)) return Response.json({ error: "Koin tidak valid" }, { status: 400 });
  try {
    const r = await cached(`analyst:quant:${coin}`, 300_000, () => quantReport(coin));
    return Response.json({ ...r.value, at: r.at, stale: r.stale });
  } catch (e) {
    return failure(e);
  }
}
