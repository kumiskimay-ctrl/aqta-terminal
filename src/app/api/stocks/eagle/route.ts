import { NextResponse } from "next/server";
import { logAndSanitize } from "@/lib/apiError";
import { loadEagle } from "@/server/eagleData";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try { const r = await loadEagle(); return NextResponse.json({ ...r.value, stale: r.stale }); }
  catch (e) { return NextResponse.json({ error: logAndSanitize("stocks-eagle", e, "Eagle Eye belum bisa dihitung. Coba lagi sebentar lagi.") }, { status: 502 }); }
}
