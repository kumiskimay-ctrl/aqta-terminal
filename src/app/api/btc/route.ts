import type { BtcData } from "@/lib/types";
import { cached, failure, getJson, settled } from "@/server/cache";

/** Jaringan Bitcoin dari mempool.space dan indeks Fear & Greed dari alternative.me. Cache 60 detik. */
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
    getJson<{ data: { value: string; value_classification: string; timestamp: string }[] }>(
      "https://api.alternative.me/fng/?limit=30",
    ),
  ]);
  const f = settled(fees);
  const m = settled(mempool);
  const h = settled(hashrate);
  const d = settled(difficulty);
  const g = settled(fng)?.data ?? null;
  if (!f && !m && !g) throw new Error("mempool.space dan alternative.me tidak terjangkau");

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
    fearGreed: g?.length
      ? {
          value: Number(g[0].value),
          label: g[0].value_classification,
          history: g.map((x) => ({ t: Number(x.timestamp) * 1000, v: Number(x.value) })).reverse(),
        }
      : null,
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
