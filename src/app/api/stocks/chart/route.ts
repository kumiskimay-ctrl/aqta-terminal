import { NextResponse, type NextRequest } from "next/server";
import { logAndSanitize } from "@/lib/apiError";
import { loadOhlc, TFS, type Tf } from "@/server/stockOhlc";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const code = (req.nextUrl.searchParams.get("code") ?? "").toUpperCase();
  const tf = (req.nextUrl.searchParams.get("tf") ?? "1D") as Tf;
  if (!/^[A-Z]{4}$/.test(code)) return NextResponse.json({ error: "Kode saham tidak valid." }, { status: 400 });
  if (!TFS.includes(tf)) return NextResponse.json({ error: "Timeframe tidak dikenal." }, { status: 400 });
  try {
    const r = await loadOhlc(code, tf);
    return NextResponse.json({ code, tf, at: r.at, stale: r.stale, bars: r.value });
  } catch (e) {
    return NextResponse.json({ error: logAndSanitize("stocks-chart", e, `Grafik ${code} belum bisa dimuat. Coba lagi sebentar lagi.`) }, { status: 502 });
  }
}
