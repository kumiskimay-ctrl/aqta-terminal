import type { NextRequest } from "next/server";
import { failure } from "@/server/cache";
import { quotesFor } from "@/server/prices";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Harga terkini untuk alert harga dan paper trading, dari SEMUA koin: simbol, alamat kontrak token (semua chain)
 * atau cg:<id CoinGecko>. `prices` tetap berisi angka saja (kompatibel); `quotes` berisi sumber, jenis pasar, likuiditas.
 */
export async function GET(req: NextRequest) {
  const keys = (req.nextUrl.searchParams.get("coins") ?? "").split(",").map((c) => c.trim()).filter(Boolean).slice(0, 50);
  try {
    const r = await quotesFor(keys);
    const prices: Record<string, number | null> = {};
    for (const [k, q] of Object.entries(r.quotes)) prices[k] = q?.price ?? null;
    const source = [...new Set(Object.values(r.quotes).flatMap((q) => (q ? [q.source] : [])))].join(" + ") || "tidak ada sumber";
    return Response.json({ at: r.at, stale: r.stale, source, prices, quotes: r.quotes });
  } catch (e) {
    return failure(e);
  }
}
