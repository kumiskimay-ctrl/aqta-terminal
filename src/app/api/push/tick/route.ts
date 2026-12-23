import { NextRequest, NextResponse } from "next/server";
import { hashOf, loadSubs, vapidReady } from "@/server/push";
import { dispatchPush } from "@/server/pushDispatch";

/** Dipanggil halaman yang sedang terbuka (tiap beberapa menit) supaya notifikasi tidak menunggu penjadwal. Hanya mengirim ke langganan milik perangkat itu. */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  if (!vapidReady()) return NextResponse.json({ ok: false, reason: "VAPID belum diatur" });
  const { endpoint } = (await req.json().catch(() => ({}))) as { endpoint?: string };
  if (!endpoint || typeof endpoint !== "string") return NextResponse.json({ error: "Langganan tidak ada." }, { status: 400 });
  const h = hashOf(endpoint);
  const mine = (await loadSubs()).filter(([k]) => k === h);
  if (!mine.length) return NextResponse.json({ ok: false, reason: "Langganan tidak ditemukan di server. Matikan lalu aktifkan lagi." });
  const sent = await dispatchPush(mine);
  return NextResponse.json({ ok: true, sent });
}
