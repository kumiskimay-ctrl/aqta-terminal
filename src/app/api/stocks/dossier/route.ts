import { NextResponse, type NextRequest } from "next/server";
import { logAndSanitize } from "@/lib/apiError";
import { loadDossier } from "@/server/dossier";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const code = (req.nextUrl.searchParams.get("code") ?? "").toUpperCase();
  if (!/^[A-Z]{4}$/.test(code)) return NextResponse.json({ error: "Kode saham tidak valid." }, { status: 400 });
  try {
    const r = await loadDossier(code);
    if (!r) return NextResponse.json({ error: `Kode ${code} tidak ditemukan di data IDX saat ini.` }, { status: 404 });
    return NextResponse.json(r);
  } catch (e) {
    return NextResponse.json({ error: logAndSanitize("stocks-dossier", e, `Dossier ${code} belum bisa disusun. Coba lagi sebentar lagi.`) }, { status: 502 });
  }
}
