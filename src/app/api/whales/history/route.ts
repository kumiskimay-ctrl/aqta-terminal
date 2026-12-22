import type { NextRequest } from "next/server";
import { failure } from "@/server/cache";
import { whaleHistory } from "@/server/whaleHistory";

export const dynamic = "force-dynamic";

/** Riwayat whale (≥ $1M) yang direkam sendiri; `?days=` 1–35. */
export async function GET(req: NextRequest) {
  const days = Math.min(35, Math.max(1, Number(req.nextUrl.searchParams.get("days") ?? 7) || 7));
  try {
    return Response.json(await whaleHistory(days));
  } catch (e) {
    return failure(e);
  }
}
