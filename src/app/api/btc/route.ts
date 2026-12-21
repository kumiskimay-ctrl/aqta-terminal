import type { BtcData } from "@/lib/types";
import { cached, failure, getJson, settled } from "@/server/cache";
import { fearGreedHistory } from "@/server/fearGreed";

/** Jaringan Bitcoin dari mempool.space dan indeks Fear & Greed dari CoinMarketCap (cadangan: alternative.me). Cache 60 detik. */
const MEMPOOL = "https://mempool.space/api";

export const dynamic = "force-dynamic";

async function load(): Promise<Omit<BtcData, "at" | "stale">> {
  const [height, fees, mempool, hashrate, difficulty, fng] = await Promise.allSettled([
    getJson<number>(`${MEMPOOL}/blocks/tip/height`),
    getJson<{ fastestFee: number; halfHourFee: number; hourFee: number; economyFee: number }>(`${MEMPOOL}/v1/fees/recommended`),
    getJson<{ count: number; vsize: number }>(`${MEMPOOL}/mempool`),
    getJson<{ currentHashrate: number }>(`${MEMPOOL}/v1/mining/hashrate/3d`),
    getJson<{ progressPercent: number; difficultyChange: number; remainingBlocks: number; estimatedRetargetDate: number }>(
      `${MEMPOOL}/v1/difficulty-adjustment`,
    ),
    fearGreedHistory(30),
  ]);
  const f = settled(fees);
  const m = settled(mempool);
  const h = settled(hashrate);
  const d = settled(difficulty);
  const g = settled(fng);
  if (!f && !m && !g) throw new Error("mempool.space dan sumber Fear & Greed tidak terjangkau");

  return {
    failed: [
      [f, "biaya"],
      [m, "mempool"],
      [h, "hashrate"],
      [d, "difficulty"],
      [g, "Fear & Greed"],
    ]
      .filter(([ok]) => !ok)
      .map(([, name]) => name as string),
    height: settled(height),
    fees: f ? { fast: f.fastestFee, halfHour: f.halfHourFee, hour: f.hourFee, economy: f.economyFee } : null,
    mempool: m ? { count: m.count, vsize: m.vsize } : null,
    hashrate: h ? h.currentHashrate / 1e18 : null,
    difficulty: d
      ? { progress: d.progressPercent, change: d.difficultyChange, remainingBlocks: d.remainingBlocks, retargetAt: d.estimatedRetargetDate }
      : null,
    fearGreed: g ? { value: g.value, label: g.label, source: g.source, history: g.history } : null,
  };
}

export async function GET() {
  try {
    const { value, at, stale } = await cached("btc", 60_000, load);
    return Response.json({ ...value, at, stale } satisfies BtcData);
  } catch (error) {
    return failure(error);
  }
}
