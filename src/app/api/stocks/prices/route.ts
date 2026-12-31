import { NextResponse } from "next/server";
import { loadIdx } from "@/server/idxData";

export const dynamic = "force-dynamic";

/** Harga terakhir beberapa saham dari screener IDX (tertunda sekitar 10 menit). Dipakai Meja Trading. */
export async function GET(req: Request) {
  const codes = (new URL(req.url).searchParams.get("codes") ?? "").toUpperCase().split(",").filter((c) => /^[A-Z]{4}$/.test(c)).slice(0, 40);
  try {
    const { value, at } = await loadIdx();
    const by = new Map(value.map((r) => [r.code, r]));
    const prices: Record<string, number | null> = {}, names: Record<string, string> = {};
    for (const c of codes) { prices[c] = by.get(c)?.price ?? null; names[c] = by.get(c)?.name ?? ""; }
    return NextResponse.json({ prices, names, at });
  } catch {
    return NextResponse.json({ error: "Harga belum bisa dimuat. Coba lagi sebentar lagi." }, { status: 502 });
  }
}
