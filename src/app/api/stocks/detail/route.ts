import { NextResponse } from "next/server";
import { logAndSanitize } from "@/lib/apiError";
import { loadDetail } from "@/server/stockDetail";

export const dynamic = "force-dynamic";

/** Semua data satu saham IDX yang dihitung sistem (tanpa input pengguna). GET /api/stocks/detail?code=BBCA */
export async function GET(req: Request) {
  const code = new URL(req.url).searchParams.get("code")?.trim().toUpperCase() ?? "";
  if (!/^[A-Z]{4}$/.test(code)) return NextResponse.json({ error: "Kode saham harus 4 huruf, mis. BBCA." }, { status: 400 });
  try {
    const d = await loadDetail(code, { series: true });
    if (!d) return NextResponse.json({ error: `Kode ${code} tidak ditemukan di data IDX saat ini.` }, { status: 404 });
    return NextResponse.json(d);
  } catch (e) {
    return NextResponse.json({ error: logAndSanitize("stocks-detail", e, "Data IDX belum bisa dimuat. Coba lagi sebentar lagi.") }, { status: 502 });
  }
}
