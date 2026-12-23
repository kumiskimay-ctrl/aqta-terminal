import type { MarketsData } from "@/lib/types";
import type { MarketRow } from "@/lib/types";
import { cached, failure, peek } from "@/server/cache";
import { loadMarkets, MARKETS_KEY } from "@/server/markets";

export const dynamic = "force-dynamic";

/** Salinan yang disegarkan penjadwal dipakai langsung selama masih segar, sehingga pelanggan tidak memanggil CoinGecko. */
const FRESH_MS = 8 * 60_000;

export async function GET() {
  try {
    const snap = await peek<MarketRow[]>(MARKETS_KEY);
    if (snap && Date.now() - snap.at < FRESH_MS) return Response.json({ coins: snap.value, at: snap.at, stale: false } satisfies MarketsData);
    const { value, at, stale } = await cached(MARKETS_KEY, 90_000, loadMarkets);
    return Response.json({ coins: value, at, stale } satisfies MarketsData);
  } catch (error) {
    return failure(error);
  }
}
