import { NextResponse } from "next/server";
import { rGet } from "@/server/redis";

export const dynamic = "force-dynamic";

/** Market Brief terakhir yang dibuat otomatis setelah penutupan. Membaca tidak memanggil LLM dan tidak memakai kuota pengguna. */
export async function GET() {
  const raw = await rGet("aqta:ai:brief:latest:v1").catch(() => null);
  if (!raw) return NextResponse.json({ ok: false, code: "data", message: "Market Brief otomatis belum dibuat. Brief dibuat setelah penutupan bursa (±18.27 WIB) bila AI aktif." });
  return NextResponse.json(JSON.parse(raw));
}
