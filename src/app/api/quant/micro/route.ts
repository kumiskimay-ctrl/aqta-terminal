import type { NextRequest } from "next/server";
import { failure } from "@/server/cache";
import { microstructure } from "@/server/quant/micro";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Microstructure langsung: order book, OFI sampel, CVD, Kyle's λ, market impact, klaster likuidasi. */
export async function GET(req: NextRequest) {
  const coin = req.nextUrl.searchParams.get("coin") ?? "BTC";
  if (!/^[A-Za-z0-9]{1,15}$/.test(coin)) return Response.json({ error: "Koin tidak valid" }, { status: 400 });
  try {
    return Response.json(await microstructure(coin));
  } catch (e) {
    return failure(e);
  }
}
