import type { NextRequest } from "next/server";
import { failure } from "@/server/cache";
import { quantDecision } from "@/server/quant/decision";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Keputusan kuantitatif satu koin (faktor causal, kalibrasi probabilitas historis, ukuran posisi). */
export async function GET(req: NextRequest) {
  const coin = req.nextUrl.searchParams.get("coin") ?? "BTC";
  if (!/^[A-Za-z0-9]{1,15}$/.test(coin)) return Response.json({ error: "Koin tidak valid" }, { status: 400 });
  try {
    return Response.json(await quantDecision(coin));
  } catch (e) {
    return failure(e);
  }
}
