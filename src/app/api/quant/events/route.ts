import type { NextRequest } from "next/server";
import { failure } from "@/server/cache";
import { eventStudy } from "@/server/quant/events";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Event study + korelasi prediktif (IC, t Newey–West, placebo, Bonferroni). */
export async function GET(req: NextRequest) {
  const coin = req.nextUrl.searchParams.get("coin") ?? "BTC";
  if (!/^[A-Za-z0-9]{1,15}$/.test(coin)) return Response.json({ error: "Koin tidak valid" }, { status: 400 });
  try {
    return Response.json(await eventStudy(coin));
  } catch (e) {
    return failure(e);
  }
}
