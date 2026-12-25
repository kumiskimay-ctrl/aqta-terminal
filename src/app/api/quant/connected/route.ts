import type { NextRequest } from "next/server";
import { failure } from "@/server/cache";
import { connectedIntel } from "@/server/quant/connectData";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Intelijen terhubung: uji lead-lag antar lapisan (on-chain, derivatif, order flow, likuiditas) terhadap harga, dua tahap. */
export async function GET(req: NextRequest) {
  try {
    return Response.json(await connectedIntel(req.nextUrl.searchParams.get("coin") ?? "BTC"));
  } catch (e) {
    return failure(e);
  }
}
