import { timingSafeEqual } from "node:crypto";
import { NextRequest } from "next/server";
import { loadSubs, vapidReady } from "@/server/push";
import { dispatchPush } from "@/server/pushDispatch";

/** Dipanggil penjadwal (GitHub Actions tiap 5 menit). Mengirim ringkasan santai: satu notifikasi per kategori, jeda minimal 15 menit. */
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
  if (!authorized(req)) return Response.json({ error: "Tidak diizinkan." }, { status: 401 });
  if (!vapidReady()) return Response.json({ ok: false, reason: "VAPID belum diatur" });
  const subs = await loadSubs();
  if (!subs.length) return Response.json({ ok: true, subs: 0 });

  const sent = await dispatchPush(subs);
  return Response.json({ ok: true, subs: subs.length, sent });
}
