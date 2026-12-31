import { handleNotification } from "@/server/billing";

export const dynamic = "force-dynamic";

/** Dipanggil server Midtrans (tanpa sesi). Keasliannya diperiksa lewat signature_key. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ ok: false }, { status: 400 });
  try {
    const status = await handleNotification(body);
    return Response.json({ ok: status === 200 }, { status });
  } catch (e) {
    console.error("[billing] notifikasi gagal diproses:", e);
    return Response.json({ ok: false }, { status: 500 });
  }
}
