import { NextResponse, type NextRequest } from "next/server";
import { enqueue, readResult, validCode } from "@/server/narrativeDaily";

/** Hasil Narrative vs Reality yang sudah dihitung otomatis. Emiten yang belum ada masuk antrean untuk perhitungan harian berikutnya. */
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const code = (req.nextUrl.searchParams.get("kode") ?? "").toUpperCase();
  if (!validCode(code)) return NextResponse.json({ error: "Kode saham tidak valid." }, { status: 400 });
  const result = await readResult(code);
  if (!result) {
    await enqueue(code);
    return NextResponse.json({ pending: true });
  }
  return NextResponse.json({ pending: false, result });
}
