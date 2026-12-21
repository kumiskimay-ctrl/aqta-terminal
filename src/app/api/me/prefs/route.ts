import { NextResponse } from "next/server";
import { isEcosystem } from "@/lib/ecosystem";
import { getPrefs, setPrefs, storeKind } from "@/server/userStore";

export const dynamic = "force-dynamic";

/** Email hanya diambil dari header yang diisi proxy setelah sesi diverifikasi; klien tidak bisa memilih pengguna lain. */
function userOf(req: Request): string | null {
  const raw = req.headers.get("x-aqta-user");
  return raw ? decodeURIComponent(raw) : null;
}

export async function GET(req: Request) {
  const email = userOf(req);
  if (!email) return NextResponse.json({ error: "Sesi habis." }, { status: 401 });
  try {
    return NextResponse.json({ prefs: await getPrefs(email), store: storeKind() });
  } catch {
    return NextResponse.json({ error: "Penyimpanan preferensi tidak tersedia." }, { status: 503 });
  }
}

export async function PUT(req: Request) {
  const email = userOf(req);
  if (!email) return NextResponse.json({ error: "Sesi habis." }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { lastEco?: unknown } | null;
  if (!body || (body.lastEco !== undefined && !isEcosystem(body.lastEco))) return NextResponse.json({ error: "Isi tidak valid." }, { status: 400 });
  try {
    return NextResponse.json({ prefs: await setPrefs(email, { lastEco: body.lastEco as "crypto" | "stocks" | undefined }), store: storeKind() });
  } catch {
    return NextResponse.json({ error: "Penyimpanan preferensi tidak tersedia." }, { status: 503 });
  }
}
