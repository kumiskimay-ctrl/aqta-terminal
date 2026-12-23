import { NextRequest, NextResponse } from "next/server";
import { hashOf, loadSubs, removeSub, sendPush, vapidReady } from "@/server/push";

/** Kirim satu notifikasi uji ke perangkat ini untuk memastikan seluruh jalurnya bekerja. */
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!vapidReady()) return NextResponse.json({ ok: false, error: "Kunci VAPID belum diatur di server." }, { status: 503 });
  const { endpoint } = (await req.json().catch(() => ({}))) as { endpoint?: string };
  if (!endpoint) return NextResponse.json({ ok: false, error: "Langganan tidak ada." }, { status: 400 });
  const h = hashOf(endpoint);
  const hit = (await loadSubs()).find(([k]) => k === h);
  if (!hit) return NextResponse.json({ ok: false, error: "Langganan belum tersimpan di server. Matikan lalu aktifkan lagi." }, { status: 404 });
  const alive = await sendPush(hit[1], { title: "AQUANT LABS: tes notifikasi", body: "Jika Anda melihat ini, notifikasi latar belakang berfungsi di perangkat ini.", url: "/alerts?tab=feed", tag: "aqta-test" });
  if (!alive) { await removeSub(endpoint); return NextResponse.json({ ok: false, error: "Langganan sudah kedaluwarsa. Aktifkan ulang." }, { status: 410 }); }
  return NextResponse.json({ ok: true });
}
