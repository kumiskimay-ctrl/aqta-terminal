import { NextResponse, type NextRequest } from "next/server";
import { autoItems } from "@/lib/stocks/promiseAuto";
import { enqueue, readResult, validCode } from "@/server/narrativeDaily";
import { loadQuarterly } from "@/server/quarterly";

/** Janji manajemen otomatis dari dokumen resmi IDX yang sudah dibaca harian, dicocokkan dengan laporan keuangan kuartalan. */
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const code = (req.nextUrl.searchParams.get("kode") ?? "").toUpperCase();
  if (!validCode(code)) return NextResponse.json({ error: "Kode saham tidak valid." }, { status: 400 });
  const res = await readResult(code);
  if (!res) { await enqueue(code); return NextResponse.json({ pending: true }); }
  const q = await loadQuarterly(code).catch(() => null);
  return NextResponse.json({ pending: false, at: res.at, docs: res.docs.filter((d) => d.kind === "paparan" || d.kind === "tahunan"), withActuals: !!q?.rows.length, items: autoItems(code, res.promises ?? [], q?.rows ?? []) });
}
