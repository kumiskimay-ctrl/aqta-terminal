import { cached, failure, getJson } from "@/server/cache";

/**
 * Likuidasi terbaru dari OKX (endpoint publik gratis) untuk koin-koin utama.
 * Ukuran kontrak dikonversi ke USD memakai ctVal tiap instrumen. Cache 30 detik.
 */
export const dynamic = "force-dynamic";

const COINS = ["BTC", "ETH", "SOL", "XRP", "DOGE", "BNB", "SUI", "ADA", "LINK", "AVAX", "PEPE", "HYPE", "LTC", "TRX", "WIF", "TON"];

export interface Liq {
  coin: string;
  side: "long" | "short";
  usd: number;
  price: number;
  t: number;
}
export interface LiqData {
  at: number;
  stale: boolean;
  items: Liq[];
  totals: { coin: string; long: number; short: number }[];
}

export async function GET() {
  try {
    const { value, at, stale } = await cached("derivs:liqs", 30_000, async () => {
      const inst = await cached("okx:inst", 6 * 3600_000, () =>
        getJson<{ data: { instId: string; ctVal: string }[] }>("https://www.okx.com/api/v5/public/instruments?instType=SWAP"),
      );
      const ctVal = new Map(inst.value.data.map((i) => [i.instId, Number(i.ctVal)]));
      const results = await Promise.allSettled(
        COINS.map((c) =>
          getJson<{ data: { instId?: string; uly: string; details: { posSide: string; sz: string; bkPx: string; ts: string }[] }[] }>(
            `https://www.okx.com/api/v5/public/liquidation-orders?instType=SWAP&uly=${c}-USDT&state=filled&limit=100`,
          ).then((d) => ({ c, d })),
        ),
      );
      const items: Liq[] = [];
      for (const r of results) {
        if (r.status !== "fulfilled") continue;
        const { c, d } = r.value;
        const cv = ctVal.get(`${c}-USDT-SWAP`) ?? 1;
        for (const group of d.data ?? []) {
          for (const x of group.details ?? []) {
            const price = Number(x.bkPx);
            const usd = Number(x.sz) * cv * price;
            if (!Number.isFinite(usd)) continue;
            items.push({ coin: c, side: x.posSide === "short" ? "short" : "long", usd, price, t: Number(x.ts) });
          }
        }
      }
      if (!items.length && results.every((r) => r.status === "rejected")) throw new Error("OKX tidak terjangkau");
      items.sort((a, b) => b.t - a.t);
      const dayAgo = Date.now() - 86_400_000;
      const totals = COINS.map((coin) => {
        const mine = items.filter((i) => i.coin === coin && i.t > dayAgo);
        return {
          coin,
          long: mine.filter((i) => i.side === "long").reduce((a, b) => a + b.usd, 0),
          short: mine.filter((i) => i.side === "short").reduce((a, b) => a + b.usd, 0),
        };
      }).filter((t) => t.long + t.short > 0);
      return { items: items.slice(0, 300), totals };
    });
    return Response.json({ ...value, at, stale } satisfies LiqData);
  } catch (error) {
    return failure(error);
  }
}
