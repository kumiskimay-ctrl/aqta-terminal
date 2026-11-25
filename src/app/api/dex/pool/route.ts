import type { NextRequest } from "next/server";
import { cached, failure } from "@/server/cache";
import { gt, toPoolRows, type GtIncluded, type GtPool, type PoolRow } from "@/server/gecko-terminal";

/**
 * Detail satu pool ala fomo/DexScreener: statistik, candle OHLCV, dan transaksi terbaru (siapa beli/jual).
 * Sumber: GeckoTerminal. tf: 5m | 15m | 1h | 4h | 1d. Cache 30 detik.
 */
export const dynamic = "force-dynamic";

export interface PoolTrade {
  time: number;
  kind: "buy" | "sell";
  usd: number;
  price: number | null;
  amount: number;
  wallet: string;
  tx: string;
}
export interface PoolDetail {
  at: number;
  stale: boolean;
  pool: PoolRow;
  stats: Record<"m5" | "m15" | "m30" | "h1" | "h6" | "h24", { buys: number; sells: number; buyers: number | null; sellers: number | null; volume: number | null; change: number | null }>;
  candles: { time: number; open: number; high: number; low: number; close: number; volume: number }[];
  trades: PoolTrade[];
  explorer: string | null;
}

const TF: Record<string, [string, number, number]> = {
  "5m": ["minute", 5, 288],
  "15m": ["minute", 15, 300],
  "1h": ["hour", 1, 300],
  "4h": ["hour", 4, 300],
  "1d": ["day", 1, 300],
};

const EXPLORERS: Record<string, string> = {
  eth: "https://etherscan.io/tx/",
  base: "https://basescan.org/tx/",
  bsc: "https://bscscan.com/tx/",
  arbitrum: "https://arbiscan.io/tx/",
  solana: "https://solscan.io/tx/",
  polygon_pos: "https://polygonscan.com/tx/",
  avax: "https://snowtrace.io/tx/",
  ton: "https://tonviewer.com/transaction/",
  tron: "https://tronscan.org/#/transaction/",
  "sui-network": "https://suivision.xyz/txblock/",
};

/** Id chain DexScreener → id jaringan GeckoTerminal */
const DS_TO_GT: Record<string, string> = { ethereum: "eth", polygon: "polygon_pos", avalanche: "avax", sui: "sui-network" };

type Attr = Record<string, string | null>;

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const rawNet = (sp.get("net") ?? "").trim();
  const net = DS_TO_GT[rawNet] ?? rawNet;
  const addr = (sp.get("addr") ?? "").trim();
  const tf = TF[sp.get("tf") ?? "15m"] ? (sp.get("tf") as string) : "15m";
  if (!/^[\w-]{2,30}$/.test(net) || !/^[\w.:-]{20,120}$/.test(addr)) return Response.json({ error: "Pool tidak valid" }, { status: 400 });
  try {
    const { value, at, stale } = await cached(`dexpool:${net}:${addr}:${tf}`, 30_000, async () => {
      const [unit, agg, limit] = TF[tf];
      const base = `/networks/${net}/pools/${addr}`;
      const [info, ohlcv, trades] = await Promise.all([
        gt<{ data: GtPool; included?: GtIncluded[] }>(`${base}?include=base_token,quote_token,dex`),
        gt<{ data: { attributes: { ohlcv_list: number[][] } } }>(`${base}/ohlcv/${unit}?aggregate=${agg}&limit=${limit}&currency=usd`).catch(() => null),
        gt<{ data: { attributes: Attr }[] }>(`${base}/trades`).catch(() => null),
      ]);
      const pool = toPoolRows([info.data], info.included)[0];
      const a = info.data.attributes;
      const stats = Object.fromEntries(
        (["m5", "m15", "m30", "h1", "h6", "h24"] as const).map((k) => {
          const t = a.transactions[k];
          return [
            k,
            {
              buys: t?.buys ?? 0,
              sells: t?.sells ?? 0,
              buyers: t?.buyers ?? null,
              sellers: t?.sellers ?? null,
              volume: a.volume_usd[k] != null ? Number(a.volume_usd[k]) : null,
              change: a.price_change_percentage[k] != null ? Number(a.price_change_percentage[k]) : null,
            },
          ];
        }),
      ) as PoolDetail["stats"];
      const candles = (ohlcv?.data.attributes.ohlcv_list ?? [])
        .map(([time, open, high, low, close, volume]) => ({ time, open, high, low, close, volume }))
        .sort((x, y) => x.time - y.time);
      const list: PoolTrade[] = (trades?.data ?? []).map(({ attributes: t }) => {
        const buy = t.kind === "buy";
        const amount = Number((buy ? t.to_token_amount : t.from_token_amount) ?? 0);
        return {
          time: Date.parse(t.block_timestamp ?? ""),
          kind: buy ? "buy" : "sell",
          usd: Number(t.volume_in_usd ?? 0),
          price: Number((buy ? t.price_to_in_usd : t.price_from_in_usd) ?? 0) || null,
          amount,
          wallet: t.tx_from_address ?? "",
          tx: t.tx_hash ?? "",
        };
      });
      return { pool, stats, candles, trades: list, explorer: EXPLORERS[net] ?? null };
    });
    return Response.json({ ...value, at, stale } satisfies PoolDetail);
  } catch (error) {
    return failure(error);
  }
}
