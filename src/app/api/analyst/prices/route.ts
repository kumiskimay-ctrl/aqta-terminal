import type { NextRequest } from "next/server";
import { logAndSanitize } from "@/lib/apiError";
import { cached, getJson } from "@/server/cache";

export const dynamic = "force-dynamic";

/** Harga terkini beberapa koin (untuk alert harga dan paper trading). Binance spot lebih dulu; koin yang tidak ada di sana dilengkapi dari OKX (spot, lalu perpetual). */
async function loadAll(): Promise<{ prices: Record<string, number>; source: string }> {
  const [bn, okSpot, okSwap] = await Promise.allSettled([
    getJson<{ symbol: string; price: string }[]>("https://data-api.binance.vision/api/v3/ticker/price"),
    getJson<{ data: { instId: string; last: string }[] }>("https://www.okx.com/api/v5/market/tickers?instType=SPOT"),
    getJson<{ data: { instId: string; last: string }[] }>("https://www.okx.com/api/v5/market/tickers?instType=SWAP"),
  ]);
  const prices: Record<string, number> = {};
  const used: string[] = [];
  const put = (k: string, v: number) => { if (Number.isFinite(v) && v > 0 && prices[k] == null) prices[k] = v; };
  if (bn.status === "fulfilled") { used.push("Binance"); for (const r of bn.value) if (r.symbol.endsWith("USDT")) put(r.symbol.slice(0, -4), Number(r.price)); }
  if (okSpot.status === "fulfilled") { used.push("OKX"); for (const r of okSpot.value.data) if (r.instId.endsWith("-USDT")) put(r.instId.split("-")[0], Number(r.last)); }
  if (okSwap.status === "fulfilled") { if (!used.includes("OKX")) used.push("OKX"); for (const r of okSwap.value.data) if (r.instId.endsWith("-USDT-SWAP")) put(r.instId.split("-")[0], Number(r.last)); }
  if (!used.length) throw new Error("semua sumber harga gagal");
  return { prices, source: used.join(" + ") };
}

/** Koin yang di bursa tertentu dinamai 1000X (harga per 1000 unit): bagi 1000 agar jadi harga per koin. */
function priceOf(prices: Record<string, number>, c: string): number | null {
  if (prices[c] != null) return prices[c];
  const k = prices[`1000${c}`];
  return k != null ? k / 1000 : null;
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
    for (const c of coins) out[c] = priceOf(r.value.prices, c);
    return Response.json({ at: r.at, stale: r.stale, source: r.value.source, prices: out });
  } catch (e) {
    return Response.json({ error: logAndSanitize("analyst-prices", e, "Harga belum bisa dimuat. Coba lagi sebentar lagi.") }, { status: 502 });
  }
}
