import { NextRequest, NextResponse } from "next/server";
import { hashOf, loadSub, removeSub, sendPushDetailed, vapidReady } from "@/server/push";

/** Kirim satu notifikasi uji ke perangkat ini untuk memastikan seluruh jalurnya bekerja. */
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!vapidReady()) return NextResponse.json({ ok: false, error: "Kunci VAPID belum diatur di server." }, { status: 503 });
  const { endpoint } = (await req.json().catch(() => ({}))) as { endpoint?: string };
  if (!endpoint) return NextResponse.json({ ok: false, error: "Langganan tidak ada." }, { status: 400 });
  const h = hashOf(endpoint);
  const one = await loadSub(h); const hit = one ? [h, one] as const : undefined;
  if (!hit) return NextResponse.json({ ok: false, error: "Langganan belum tersimpan di server. Matikan lalu aktifkan lagi." }, { status: 404 });
  const r = await sendPushDetailed(hit[1], { title: "AQUANT LABS: tes notifikasi", body: "Jika Anda melihat ini, notifikasi latar belakang berfungsi di perangkat ini.", url: "/alerts?tab=feed", tag: `aqta-test-${Date.now()}` });
  if (r.dead) { await removeSub(endpoint); return NextResponse.json({ ok: false, error: "Langganan sudah kedaluwarsa di browser. Klik Matikan lalu Aktifkan lagi." }, { status: 410 }); }
  if (!r.ok) {
    const hint = r.status === 401 || r.status === 403 ? "Kunci VAPID server tidak cocok dengan langganan lama. Klik Matikan lalu Aktifkan lagi." : r.status === 400 ? "Langganan rusak. Klik Matikan lalu Aktifkan lagi." : "Layanan push browser menolak pengiriman.";
    return NextResponse.json({ ok: false, error: `${hint} (kode ${r.status ?? "jaringan"}${r.detail ? `: ${r.detail}` : ""})` }, { status: 502 });
  }
  return NextResponse.json({ ok: true, status: r.status });
}
