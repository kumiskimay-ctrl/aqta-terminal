import type { NextRequest } from "next/server";
import { failure } from "@/server/cache";
import { onchainStudy } from "@/server/quant/onchain";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Event study on-chain berhistori (Coin Metrics Community): netflow bursa, transaksi abnormal, konsentrasi whale. BTC/ETH. */
export async function GET(req: NextRequest) {
  const asset = req.nextUrl.searchParams.get("asset") ?? "BTC";
  try {
    return Response.json(await onchainStudy(asset));
  } catch (e) {
    return failure(e);
  }
}
