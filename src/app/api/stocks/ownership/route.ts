import { NextResponse } from "next/server";
import { logAndSanitize } from "@/lib/apiError";
import { loadOwnership } from "@/server/ownershipStore";

export const dynamic = "force-dynamic";

/** Laporan pemegang ≥1% (KSEI) yang tersimpan di server, urut tanggal. `snaps: []` bila belum ada. */
export async function GET() {
  try { return NextResponse.json({ snaps: await loadOwnership() }); }
  catch (e) { return NextResponse.json({ snaps: [], error: logAndSanitize("stocks-ownership", e, "Data kepemilikan belum bisa dimuat. Coba lagi sebentar lagi.") }); }
}
