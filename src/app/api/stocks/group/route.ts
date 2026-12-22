import { NextResponse, type NextRequest } from "next/server";
import { loadGroup } from "@/server/idxGroups";

export const dynamic = "force-dynamic";

/** Profil grup satu emiten: anak usaha, anak usaha yang juga emiten IDX, dan induk emiten IDX (bila ada). */
export async function GET(req: NextRequest) {
  const code = (req.nextUrl.searchParams.get("code") ?? "").toUpperCase();
  if (!/^[A-Z]{4}$/.test(code)) return NextResponse.json({ error: "Kode saham tidak valid." }, { status: 400 });
  return NextResponse.json(await loadGroup(code));
}
