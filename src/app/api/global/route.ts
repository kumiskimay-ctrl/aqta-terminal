import { snapshot, failure } from "@/server/cache";
import { GLOBAL_KEY, loadGlobal } from "@/server/snapshots";

/** Pita data global: market cap total, dominasi, Fear & Greed, biaya BTC, gas ETH. Cache 2 menit. */
export const dynamic = "force-dynamic";

export interface GlobalData {
  at: number;
  stale: boolean;
  mcap: number | null;
  mcapCh24h: number | null;
  volume: number | null;
  btcDom: number | null;
  ethDom: number | null;
  coins: number | null;
  fng: { value: number; label: string; source: string } | null;
  btcFee: number | null;
  ethGwei: number | null;
}

export async function GET() {
  try {
    const { value, at, stale } = await snapshot(GLOBAL_KEY, 120000, loadGlobal);
    return Response.json({ ...value, at, stale } satisfies GlobalData);
  } catch (error) {
    return failure(error);
  }
}
