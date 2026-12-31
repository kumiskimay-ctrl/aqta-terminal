import { NextResponse } from "next/server";
import { sessionUser } from "@/server/auth";
import { cleanAcct } from "@/lib/paper";
import { getPaper, putPaper } from "@/server/paperStore";
import { storeKind } from "@/server/userStore";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const email = await sessionUser(req);
  if (!email) return NextResponse.json({ error: "Sesi habis." }, { status: 401 });
  try {
    return NextResponse.json({ acct: await getPaper(email), store: storeKind() });
  } catch {
    return NextResponse.json({ error: "Penyimpanan tidak tersedia." }, { status: 503 });
  }
}

export async function PUT(req: Request) {
  const email = await sessionUser(req);
  if (!email) return NextResponse.json({ error: "Sesi habis." }, { status: 401 });
  const text = await req.text();
  if (text.length > 1_500_000) return NextResponse.json({ error: "Data terlalu besar." }, { status: 413 });
  let body: { acct?: unknown } | null = null;
  try { body = JSON.parse(text) as { acct?: unknown }; } catch { body = null; }
  const acct = cleanAcct(body?.acct);
  if (!acct) return NextResponse.json({ error: "Isi tidak valid." }, { status: 400 });
  try {
    return NextResponse.json({ acct: await putPaper(email, acct), store: storeKind() });
  } catch {
    return NextResponse.json({ error: "Penyimpanan tidak tersedia." }, { status: 503 });
  }
}
