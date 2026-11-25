import { cached, failure } from "@/server/cache";
import { binanceAll, bybitAll, hyperliquidAll, okxAll, okxFunding, type Venue, type VenueRow } from "@/server/derivs";

/**
 * Papan lintas bursa (ala CoinGlass): per koin, funding 8 jam & OI di tiap bursa + total.
 * Bursa yang gagal (mis. Binance/Bybit memblokir wilayah server) dilewati dan dicatat. Cache 60 detik.
 */
export const dynamic = "force-dynamic";

export interface FundingRow {
  coin: string;
  price: number | null;
  ch24h: number | null;
  oiTotal: number;
  volTotal: number;
  /** Funding rata-rata tertimbang OI */
  fundingAvg: number | null;
  venues: Partial<Record<Venue, { funding: number | null; oiUsd: number | null; volumeUsd: number | null }>>;
}
export interface FundingBoard {
  at: number;
  stale: boolean;
  venues: Venue[];
  failed: Venue[];
  rows: FundingRow[];
}

export async function GET() {
  try {
    const { value, at, stale } = await cached("derivs:funding", 60_000, async () => {
      const sources: [Venue, () => Promise<VenueRow[]>][] = [
        ["Binance", binanceAll],
        ["Bybit", bybitAll],
        ["OKX", okxAll],
        ["Hyperliquid", hyperliquidAll],
      ];
      const results = await Promise.allSettled(sources.map(([, f]) => f()));
      const failed: Venue[] = [];
      const all: VenueRow[] = [];
      results.forEach((r, i) => {
        if (r.status === "fulfilled") all.push(...r.value);
        else failed.push(sources[i][0]);
      });
      if (!all.length) throw new Error("Tidak ada bursa derivatif yang terjangkau");
      const byCoin = new Map<string, FundingRow>();
      for (const r of all) {
        const row = byCoin.get(r.coin) ?? { coin: r.coin, price: null, ch24h: null, oiTotal: 0, volTotal: 0, fundingAvg: null, venues: {} };
        row.venues[r.venue] = { funding: r.funding, oiUsd: r.oiUsd, volumeUsd: r.volumeUsd };
        row.oiTotal += r.oiUsd ?? 0;
        row.volTotal += r.volumeUsd ?? 0;
        row.price ??= r.price;
        row.ch24h ??= r.ch24h;
        byCoin.set(r.coin, row);
      }
      // OKX tidak punya endpoint funding massal: ambil untuk 30 koin dengan OI terbesar.
      const okxTop = [...byCoin.values()]
        .filter((r) => r.venues.OKX)
        .sort((a, b) => b.oiTotal - a.oiTotal)
        .slice(0, 30);
      await Promise.all(
        okxTop.map(async (r) => {
          const f = await okxFunding(r.coin).catch(() => null);
          if (r.venues.OKX) r.venues.OKX.funding = f;
        }),
      );
      const rows = [...byCoin.values()].map((row) => {
        let w = 0;
        let s = 0;
        let plain = 0;
        let k = 0;
        for (const v of Object.values(row.venues)) {
          if (v?.funding == null) continue;
          plain += v.funding;
          k++;
          if (v.oiUsd) {
            s += v.funding * v.oiUsd;
            w += v.oiUsd;
          }
        }
        return { ...row, fundingAvg: w ? s / w : k ? plain / k : null };
      });
      rows.sort((a, b) => b.oiTotal + b.volTotal / 10 - (a.oiTotal + a.volTotal / 10));
      return { venues: sources.map(([v]) => v), failed, rows: rows.slice(0, 250) };
    });
    return Response.json({ ...value, at, stale } satisfies FundingBoard);
  } catch (error) {
    return failure(error);
  }
}
