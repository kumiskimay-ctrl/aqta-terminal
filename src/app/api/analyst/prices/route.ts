import type { NextRequest } from "next/server";
import { logAndSanitize } from "@/lib/apiError";
import { cached, getJson } from "@/server/cache";

export const dynamic = "force-dynamic";

/** Harga terkini beberapa koin (untuk alert harga dan paper trading). Binance spot, OKX sebagai cadangan. */
async function loadAll(): Promise<{ prices: Record<string, number>; source: string }> {
  try {
    const rows = await getJson<{ symbol: string; price: string }[]>("https://data-api.binance.vision/api/v3/ticker/price");
    const prices: Record<string, number> = {};
    for (const r of rows) if (r.symbol.endsWith("USDT")) prices[r.symbol.slice(0, -4)] = Number(r.price);
    return { prices, source: "Binance spot" };
  } catch {
    const d = await getJson<{ data: { instId: string; last: string }[] }>("https://www.okx.com/api/v5/market/tickers?instType=SWAP");
    const prices: Record<string, number> = {};
    for (const r of d.data) if (r.instId.endsWith("-USDT-SWAP")) prices[r.instId.split("-")[0]] = Number(r.last);
    return { prices, source: "OKX perpetual" };
  }
}

export async function GET(req: NextRequest) {
  const coins = (req.nextUrl.searchParams.get("coins") ?? "")
    .split(",")
    .map((c) => c.trim().toUpperCase().replace(/USDT$/, ""))
    .filter((c) => /^[A-Z0-9]{1,15}$/.test(c))
    .slice(0, 50);
  try {
    const r = await cached("analyst:prices", 4_000, loadAll);
    const out: Record<string, number | null> = {};
    for (const c of coins) out[c] = r.value.prices[c] ?? r.value.prices[`1000${c}`] ?? null;
    return Response.json({ at: r.at, stale: r.stale, source: r.value.source, prices: out });
  } catch (e) {
    return Response.json({ error: logAndSanitize("analyst-prices", e, "Harga belum bisa dimuat. Coba lagi sebentar lagi.") }, { status: 502 });
  }
}
