import { cached, failure } from "@/server/cache";
import { coinFlows, exchangeFlows, smartMoneyBoard, topMovements } from "@/server/whaleIntel";
import { ensureWhaleWatcher } from "@/server/whales";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Dashboard whale: top transaksi, smart money, tracker akumulasi/distribusi, arus exchange. */
export async function GET() {
  try {
    await ensureWhaleWatcher();
    const [top, smart] = await Promise.all([
      cached("whales:top", 45_000, () => topMovements(25)),
      cached("whales:smart", 120_000, () => smartMoneyBoard()).catch(() => null),
    ]);
    return Response.json({ at: Date.now(), top: top.value, smart: smart?.value ?? null, coins: coinFlows(24), exchange: exchangeFlows() });
  } catch (e) {
    return failure(e);
  }
}
