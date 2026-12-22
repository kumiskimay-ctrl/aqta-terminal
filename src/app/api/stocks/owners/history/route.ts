import { NextResponse } from "next/server";
import { ownerArchiveDates, ownerHistory } from "@/server/idxOwners";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const code = (new URL(req.url).searchParams.get("code") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  if (!code) return NextResponse.json({ error: "kode kosong" }, { status: 400 });
  const [hist, dates] = await Promise.all([ownerHistory(code), ownerArchiveDates()]);
  return NextResponse.json({ code, archiveDates: dates.length, history: hist });
}
