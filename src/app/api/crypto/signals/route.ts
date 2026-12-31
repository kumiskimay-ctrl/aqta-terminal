import type { NextRequest } from "next/server";
import { failure } from "@/server/cache";
import { unifiedRows } from "@/server/consensus";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Sinyal terpadu banyak koin untuk tabel (papan sinyal, scanner, quant). Nilainya dari cache yang sama dengan kartu satu koin. */
export async function GET(req: NextRequest) {
  const coins = (req.nextUrl.searchParams.get("coins") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  if (!coins.length) return Response.json({ error: "Tulis daftar koin, mis. coins=BTC,ETH" }, { status: 400 });
  try {
    return Response.json({ at: Date.now(), ...(await unifiedRows(coins)) });
  } catch (e) {
    return failure(e);
  }
}
