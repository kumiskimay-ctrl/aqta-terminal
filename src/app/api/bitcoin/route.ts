import { cached, failure } from "@/server/cache";
import { loadBtcSeries, type BtcSeries } from "@/server/btcModels";

/** Riwayat harian Bitcoin sejak 2010 + semua model (rainbow, power law, S2F, MVRV, Puell, dll.). Cache 3 jam. */
export const dynamic = "force-dynamic";

export type BtcHistory = BtcSeries & { at: number; stale: boolean };

export async function GET() {
  try {
    const { value, at, stale } = await cached("btc:series", 3 * 3600_000, loadBtcSeries);
    return Response.json({ ...value, at, stale } satisfies BtcHistory, {
      headers: { "cache-control": "private, max-age=600" },
    });
  } catch (error) {
    return failure(error);
  }
}
