/** Penerima notifikasi uang masuk dari ponsel admin (MacroDroid). Isi permintaan: teks notifikasi apa adanya. */
import { NextResponse } from "next/server";
import { handleQrisText, qrisOn, secretOk } from "@/server/qris";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!qrisOn() || !secretOk(req.headers.get("x-notify-secret"))) return NextResponse.json({ error: "Ditolak." }, { status: 403 });
  const text = (await req.text()).slice(0, 1000);
  try {
    return NextResponse.json({ result: await handleQrisText(text) });
  } catch {
    return NextResponse.json({ error: "Coba lagi." }, { status: 503 });
  }
}
