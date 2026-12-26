import { sessionUser } from "@/server/auth";
import { NextResponse } from "next/server";
import { aiExtractPromises } from "@/server/ai/extract";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const raw = await sessionUser(req);
  if (!raw) return NextResponse.json({ error: "Sesi habis." }, { status: 401 });
  const body = await req.text();
  if (body.length > 60_000) return NextResponse.json({ ok: false, message: "Teks terlalu panjang untuk AI. Tempel per bagian (maks ±30.000 karakter)." }, { status: 413 });
  let b: { teks?: unknown; tahun?: unknown };
  try {
    b = JSON.parse(body) as typeof b;
  } catch {
    return NextResponse.json({ ok: false, message: "Isi permintaan tidak valid." }, { status: 400 });
  }
  const text = typeof b.teks === "string" ? b.teks.slice(0, 30_000) : "";
  const year = Number(b.tahun);
  if (text.trim().length < 40 || !Number.isInteger(year) || year < 2000 || year > 2100)
    return NextResponse.json({ ok: false, message: "Isi teks dokumen dan tahun dokumen." }, { status: 400 });
  return NextResponse.json(await aiExtractPromises(raw, text, year));
}
