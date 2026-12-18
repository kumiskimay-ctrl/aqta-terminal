import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { refreshSnapshot } from "@/server/flowSnapshot";

/**
 * Dipanggil penjadwal (GitHub Actions tiap 30 menit). Hanya menerima header `Authorization: Bearer <CRON_SECRET>`.
 * Bila pembaruan gagal, snapshot lama dibiarkan dan statusnya dikembalikan dengan aman.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return given.length === want.length && timingSafeEqual(given, want);
}

export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET) return Response.json({ error: "CRON_SECRET belum diisi di environment." }, { status: 500 });
  if (!authorized(req)) return Response.json({ error: "Tidak diizinkan." }, { status: 401 });
  try {
    return Response.json(await refreshSnapshot());
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[onchain-flow cron] gagal:", message);
    return Response.json({ status: "error", error: message }, { status: 502 });
  }
}
