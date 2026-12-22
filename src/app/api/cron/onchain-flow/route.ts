import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { isSnapChain, refreshSnapshot } from "@/server/flowSnapshot";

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
  if (!process.env.CRON_SECRET) {
    // diagnosis salah konfigurasi: hanya status ada/kosong (tanpa nilai) dan deployment yang melayani
    const state = (v: string | undefined) => (v === undefined ? "tidak ada" : v === "" ? "kosong" : "terisi");
    return Response.json(
      {
        error: "CRON_SECRET belum diisi di environment.",
        env: { CRON_SECRET: state(process.env.CRON_SECRET), UPSTASH_REDIS_REST_URL: state(process.env.UPSTASH_REDIS_REST_URL), UPSTASH_REDIS_REST_TOKEN: state(process.env.UPSTASH_REDIS_REST_TOKEN) },
        deployment: { env: process.env.VERCEL_ENV ?? null, commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null },
      },
      { status: 500 },
    );
  }
  if (!authorized(req)) return Response.json({ error: "Tidak diizinkan." }, { status: 401 });
  const chain = req.nextUrl.searchParams.get("chain") ?? "ethereum";
  if (!isSnapChain(chain)) return Response.json({ error: "Chain tidak didukung." }, { status: 400 });
  try {
    return Response.json(await refreshSnapshot(chain));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[onchain-flow cron] gagal:", message);
    return Response.json({ status: "error", error: message }, { status: 502 });
  }
}
