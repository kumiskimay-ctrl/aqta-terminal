export const dynamic = "force-dynamic";
/** Kunci publik VAPID untuk langganan notifikasi latar belakang. */
export async function GET() {
  const k = process.env.VAPID_PUBLIC_KEY;
  if (!k) return Response.json({ error: "Notifikasi latar belakang belum diaktifkan di server." }, { status: 503 });
  return Response.json({ key: k });
}
