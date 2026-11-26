import type { NextRequest } from "next/server";
import { cached, failure } from "@/server/cache";
import { proTicker } from "@/server/proChart";

/** Ringkasan 24 jam satu koin (harga, rentang harian, % akun long). Cache 30 detik. */
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const coin = (req.nextUrl.searchParams.get("coin") ?? "BTC").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 15) || "BTC";
  try {
    const { value, at, stale } = await cached(`ticker:${coin}`, 30_000, () => proTicker(coin));
    return Response.json({ ...value, coin, at, stale });
  } catch (error) {
    return failure(error);
  }
}
