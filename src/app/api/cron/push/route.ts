import { timingSafeEqual } from "node:crypto";
import { NextRequest } from "next/server";
import { hasAccess, paywallOn } from "@/server/billing";
import { loadSubs, vapidReady } from "@/server/push";
import { mapLimit } from "@/lib/mapLimit";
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
  let subs = await loadSubs();
  // Saat berbayar, hanya kirim ke perangkat yang pemiliknya masih aktif.
  if (paywallOn()) {
    // Satu pembacaan per pemilik (bukan per perangkat), maksimal 20 sekaligus, agar Redis tidak dibanjiri saat pelanggan ribuan.
    const owners = [...new Set(subs.map(([, s]) => s.owner?.toLowerCase()).filter((o): o is string => !!o))];
    const res = await mapLimit(owners, 20, (o) => hasAccess(o));
    const paid = new Set(owners.filter((_, i) => res[i]));
    subs = subs.filter(([, s]) => !!s.owner && paid.has(s.owner.toLowerCase()));
  }
  if (!subs.length) return Response.json({ ok: true, subs: 0 });

  const sent = await dispatchPush(subs);
  return Response.json({ ok: true, subs: subs.length, sent });
}
