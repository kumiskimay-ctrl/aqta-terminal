import { NextResponse } from "next/server";
import { loadOwners } from "@/server/idxOwners";

export const dynamic = "force-dynamic";

/** Pemegang saham di atas 5% (KSEI) terbaru. `data: null` bila belum ada. */
export async function GET() {
  return NextResponse.json({ data: await loadOwners() });
}
