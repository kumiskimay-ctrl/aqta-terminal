import type { NextRequest } from "next/server";
import { cached, failure, getJson } from "@/server/cache";
import { GECKO, geckoHeaders } from "@/server/sources";

/**
 * Riwayat harga, market cap, dan volume satu koin (CoinGecko, maks 365 hari di tier gratis).
 * ?id=solana&days=1|7|30|90|365. Cache 5 menit.
 */
export const dynamic = "force-dynamic";

export interface HistoryData {
  at: number;
  stale: boolean;
  prices: [number, number][];
  mcaps: [number, number][];
  volumes: [number, number][];
}

const DAYS = new Set(["1", "7", "30", "90", "180", "365"]);

export async function GET(req: NextRequest) {
  const id = (req.nextUrl.searchParams.get("id") ?? "").toLowerCase().replace(/[^a-z0-9-]/g, "");
  const days = req.nextUrl.searchParams.get("days") ?? "30";
  if (!id || !DAYS.has(days)) return Response.json({ error: "Parameter tidak sah" }, { status: 400 });
  try {
    const { value, at, stale } = await cached(`hist:${id}:${days}`, Number(days) >= 90 ? 900_000 : 300_000, async () => {
      const d = await getJson<{ prices: [number, number][]; market_caps: [number, number][]; total_volumes: [number, number][] }>(
        `${GECKO}/coins/${id}/market_chart?vs_currency=usd&days=${days}`,
        { headers: geckoHeaders() },
      );
      return { prices: d.prices, mcaps: d.market_caps, volumes: d.total_volumes };
    });
    return Response.json({ ...value, at, stale } satisfies HistoryData);
  } catch (error) {
    return failure(error);
  }
}
