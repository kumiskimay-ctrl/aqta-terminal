import { NextResponse, type NextRequest } from "next/server";
import { logAndSanitize } from "@/lib/apiError";
import { loadBoard, loadVerdict } from "@/server/verdictData";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const code = (req.nextUrl.searchParams.get("code") ?? "").toUpperCase();
  try {
    if (!code) { const b = await loadBoard(); return NextResponse.json({ ...b.value, stale: b.stale }); }
    if (!/^[A-Z]{4}$/.test(code)) return NextResponse.json({ error: "Kode saham tidak valid." }, { status: 400 });
    const r = await loadVerdict(code);
    return r.value ? NextResponse.json({ ...r.value, stale: r.stale }) : NextResponse.json({ error: "Saham tidak ditemukan." }, { status: 404 });
  } catch (e) { return NextResponse.json({ error: logAndSanitize("stocks-verdict", e, "Penilaian belum bisa dihitung. Coba lagi sebentar lagi.") }, { status: 502 }); }
}
