import type { NextRequest } from "next/server";
import { failure } from "@/server/cache";
import { portfolioIntel } from "@/server/quant/portfolioData";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Alokasi multi-strategi (ERC, kebalikan volatilitas, varians minimum) di atas deret OOS strategi Quant Lab. */
export async function GET(req: NextRequest) {
  try {
    return Response.json(await portfolioIntel(req.nextUrl.searchParams.get("coin") ?? "BTC"));
  } catch (e) {
    return failure(e);
  }
}
