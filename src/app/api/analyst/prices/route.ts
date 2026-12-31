import type { NextRequest } from "next/server";
import { logAndSanitize } from "@/lib/apiError";
import { cached, getJson } from "@/server/cache";

export const dynamic = "force-dynamic";

/** Harga terkini beberapa koin (untuk alert harga dan paper trading). Binance spot lebih dulu; koin yang tidak ada di sana dilengkapi dari OKX (spot, lalu perpetual). */
async function loadAll(): Promise<{ prices: Record<string, number>; source: string }> {
  type Rows = { symbol: string; price: string }[];
  type Okx = { data: { instId: string; last: string }[] };
  // Urutan = prioritas: sumber di atas menang bila koin ada di beberapa tempat. Sumber lain melengkapi koin yang belum ada di spot Binance/OKX.
  const srcs: { name: string; load: () => Promise<[string, number][]> }[] = [
    { name: "Binance", load: async () => (await getJson<Rows>("https://data-api.binance.vision/api/v3/ticker/price")).filter((r) => r.symbol.endsWith("USDT")).map((r) => [r.symbol.slice(0, -4), Number(r.price)]) },
    { name: "OKX", load: async () => (await getJson<Okx>("https://www.okx.com/api/v5/market/tickers?instType=SPOT")).data.filter((r) => r.instId.endsWith("-USDT")).map((r) => [r.instId.split("-")[0], Number(r.last)]) },
    { name: "OKX", load: async () => (await getJson<Okx>("https://www.okx.com/api/v5/market/tickers?instType=SWAP")).data.filter((r) => r.instId.endsWith("-USDT-SWAP")).map((r) => [r.instId.split("-")[0], Number(r.last)]) },
    { name: "Binance", load: async () => (await getJson<Rows>("https://fapi.binance.com/fapi/v1/ticker/price")).filter((r) => r.symbol.endsWith("USDT")).map((r) => [r.symbol.slice(0, -4), Number(r.price)]) },
    { name: "Bitget", load: async () => (await getJson<{ data: { symbol: string; lastPr: string }[] }>("https://api.bitget.com/api/v2/spot/market/tickers")).data.filter((r) => r.symbol.endsWith("USDT")).map((r) => [r.symbol.slice(0, -4), Number(r.lastPr)]) },
    { name: "Bitget", load: async () => (await getJson<{ data: { symbol: string; lastPr: string }[] }>("https://api.bitget.com/api/v2/mix/market/tickers?productType=USDT-FUTURES")).data.filter((r) => r.symbol.endsWith("USDT")).map((r) => [r.symbol.slice(0, -4), Number(r.lastPr)]) },
    { name: "Gate", load: async () => (await getJson<{ currency_pair: string; last: string }[]>("https://api.gateio.ws/api/v4/spot/tickers")).filter((r) => r.currency_pair.endsWith("_USDT")).map((r) => [r.currency_pair.split("_")[0], Number(r.last)]) },
    { name: "Gate", load: async () => (await getJson<{ contract: string; last: string }[]>("https://api.gateio.ws/api/v4/futures/usdt/tickers")).filter((r) => r.contract.endsWith("_USDT")).map((r) => [r.contract.split("_")[0], Number(r.last)]) },
    { name: "MEXC", load: async () => (await getJson<Rows>("https://api.mexc.com/api/v3/ticker/price")).filter((r) => r.symbol.endsWith("USDT")).map((r) => [r.symbol.slice(0, -4), Number(r.price)]) },
    { name: "Bybit", load: async () => (await getJson<{ result: { list: { symbol: string; lastPrice: string }[] } }>("https://api.bybit.com/v5/market/tickers?category=linear")).result.list.filter((r) => r.symbol.endsWith("USDT")).map((r) => [r.symbol.slice(0, -4), Number(r.lastPrice)]) },
  ];
  const res = await Promise.allSettled(srcs.map((s) => s.load()));
  const prices: Record<string, number> = {};
  const used: string[] = [];
  res.forEach((r, i) => {
    if (r.status !== "fulfilled") return;
    if (!used.includes(srcs[i].name)) used.push(srcs[i].name);
    for (const [k, v] of r.value) if (Number.isFinite(v) && v > 0 && prices[k] == null) prices[k] = v;
  });
  if (!used.length) throw new Error("semua sumber harga gagal");
  return { prices, source: used.slice(0, 3).join(" + ") };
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
