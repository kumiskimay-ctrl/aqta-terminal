import { NextResponse } from "next/server";
import { loadIdxIngest } from "@/server/idxIngest";

export const dynamic = "force-dynamic";

/** Data broker dan arus asing resmi IDX yang dikirim kolektor. `data: null` bila belum pernah dikirim. */
export async function GET() {
  const d = await loadIdxIngest();
  return NextResponse.json({ data: d });
}
