import { NextResponse, type NextRequest } from "next/server";
import { loadLinked } from "@/server/stockLinks";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const code = (req.nextUrl.searchParams.get("code") ?? "").toUpperCase();
  if (!/^[A-Z]{4}$/.test(code)) return NextResponse.json({ error: "Kode saham tidak valid." }, { status: 400 });
  return NextResponse.json(await loadLinked(code));
}
