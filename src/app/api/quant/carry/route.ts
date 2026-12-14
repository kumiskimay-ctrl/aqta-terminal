import type { NextRequest } from "next/server";
import { failure } from "@/server/cache";
import { carryMonitor } from "@/server/quant/market";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Monitor funding, basis perpetual, APR carry, dan statistik konvergensi basis. */
export async function GET(req: NextRequest) {
  const coin = (req.nextUrl.searchParams.get("coin") ?? "BTC").toUpperCase().replace(/USDT$/, "");
  if (!/^[A-Z0-9]{1,15}$/.test(coin)) return Response.json({ error: "Koin tidak valid" }, { status: 400 });
  try {
    return Response.json(await carryMonitor(coin));
  } catch (e) {
    return failure(e);
  }
}
