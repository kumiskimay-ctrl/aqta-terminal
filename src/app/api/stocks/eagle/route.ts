import { NextResponse } from "next/server";
import { loadEagle } from "@/server/eagleData";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try { const r = await loadEagle(); return NextResponse.json({ ...r.value, stale: r.stale }); }
  catch (e) { return NextResponse.json({ error: `Eagle Eye belum bisa dihitung: ${e instanceof Error ? e.message : "gagal"}.` }, { status: 502 }); }
}
