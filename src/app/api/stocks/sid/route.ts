import { NextResponse, type NextRequest } from "next/server";
import { sidHistory } from "@/server/idxSid";

export const dynamic = "force-dynamic";

/** Riwayat jumlah SID satu saham (laporan bulanan emiten ke BEI). `series` kosong bila belum ada data. */
export async function GET(req: NextRequest) {
  const code = (req.nextUrl.searchParams.get("code") ?? "").toUpperCase();
  if (!/^[A-Z]{4}$/.test(code)) return NextResponse.json({ error: "Kode saham harus 4 huruf." }, { status: 400 });
  return NextResponse.json({ code, series: await sidHistory(code) });
}
