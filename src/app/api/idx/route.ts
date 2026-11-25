import { cached, failure } from "@/server/cache";

/**
 * Semua saham IDX dengan harga, perubahan, volume, nilai transaksi, valuasi, dan sektor.
 * Sumber: endpoint screener publik TradingView (gratis, tanpa kunci). Data bursa tertunda ±10 menit. Cache 2 menit.
 */
export const dynamic = "force-dynamic";

const COLUMNS = [
  "name",
  "description",
  "close",
  "change",
  "volume",
  "Value.Traded",
  "market_cap_basic",
  "sector",
  "price_earnings_ttm",
  "price_book_fq",
  "dividend_yield_recent",
  "Perf.W",
  "Perf.1M",
  "Perf.3M",
  "Perf.YTD",
  "Perf.Y",
  "RSI",
  "Recommend.All",
  "relative_volume_10d_calc",
  "logoid",
] as const;

export interface IdxRow {
  code: string;
  name: string;
  price: number | null;
  ch: number | null;
  volume: number | null;
  value: number | null;
  mcap: number | null;
  sector: string | null;
  pe: number | null;
  pb: number | null;
  dy: number | null;
  w1: number | null;
  m1: number | null;
  m3: number | null;
  ytd: number | null;
  y1: number | null;
  rsi: number | null;
  rating: number | null;
  rvol: number | null;
  logo: string | null;
}
export interface IdxData {
  at: number;
  stale: boolean;
  rows: IdxRow[];
}

export async function GET() {
  try {
    const { value, at, stale } = await cached("idx", 120_000, async () => {
      const res = await fetch("https://scanner.tradingview.com/indonesia/scan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          columns: COLUMNS,
          filter: [
            { left: "exchange", operation: "equal", right: "IDX" },
            { left: "type", operation: "equal", right: "stock" },
          ],
          sort: { sortBy: "market_cap_basic", sortOrder: "desc" },
          range: [0, 1200],
          markets: ["indonesia"],
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error(`screener TradingView menjawab ${res.status}`);
      const body = (await res.json()) as { data: { s: string; d: (string | number | null)[] }[] };
      const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
      return body.data.map(({ d }): IdxRow => ({
        code: String(d[0]),
        name: String(d[1] ?? ""),
        price: n(d[2]),
        ch: n(d[3]),
        volume: n(d[4]),
        value: n(d[5]),
        mcap: n(d[6]),
        sector: (d[7] as string) ?? null,
        pe: n(d[8]),
        pb: n(d[9]),
        dy: n(d[10]),
        w1: n(d[11]),
        m1: n(d[12]),
        m3: n(d[13]),
        ytd: n(d[14]),
        y1: n(d[15]),
        rsi: n(d[16]),
        rating: n(d[17]),
        rvol: n(d[18]),
        logo: d[19] ? `https://s3-symbol-logo.tradingview.com/${d[19]}.svg` : null,
      }));
    });
    return Response.json({ rows: value, at, stale } satisfies IdxData);
  } catch (error) {
    return failure(error);
  }
}
