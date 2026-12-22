import { NextResponse, type NextRequest } from "next/server";
import { loadLab } from "@/server/stockQuantLab";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const code = (req.nextUrl.searchParams.get("code") ?? "").toUpperCase();
  if (!/^[A-Z]{4}$/.test(code)) return NextResponse.json({ error: "Kode saham tidak valid." }, { status: 400 });
  try {
    const r = await loadLab(code);
    return NextResponse.json({ ...r.value, stale: r.stale });
  } catch (e) {
    return NextResponse.json({ error: `Lab kuantitatif ${code} belum bisa dihitung: ${e instanceof Error ? e.message : "gagal"}.` }, { status: 502 });
  }
}
