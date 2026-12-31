import { NextResponse, type NextRequest } from "next/server";
import { logAndSanitize } from "@/lib/apiError";
import { loadPrediction } from "@/server/prediction";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const code = (req.nextUrl.searchParams.get("code") ?? "").toUpperCase();
  if (!/^[A-Z]{4}$/.test(code)) return NextResponse.json({ error: "Kode saham tidak valid." }, { status: 400 });
  try {
    const r = await loadPrediction(code);
    return r.value ? NextResponse.json({ ...r.value, stale: r.stale }) : NextResponse.json({ error: "Data saham belum tersedia." }, { status: 404 });
  } catch (e) { return NextResponse.json({ error: logAndSanitize("stocks-prediksi", e, "Prediksi belum bisa dihitung. Coba lagi sebentar lagi.") }, { status: 502 }); }
}
