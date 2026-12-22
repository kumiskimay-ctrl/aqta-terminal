import type { NextRequest } from "next/server";
import { failure } from "@/server/cache";
import { coinConsensus } from "@/server/consensus";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Verdict terpadu satu koin: teknikal intraday + keputusan quant, dengan pengecekan keselarasan. */
export async function GET(req: NextRequest) {
  const coin = req.nextUrl.searchParams.get("coin") ?? "BTC";
  if (!/^[A-Za-z0-9]{1,15}$/.test(coin)) return Response.json({ error: "Koin tidak valid" }, { status: 400 });
  try {
    return Response.json(await coinConsensus(coin));
  } catch (e) {
    return failure(e);
  }
}
