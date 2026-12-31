import { NextResponse, type NextRequest } from "next/server";
import { logAndSanitize } from "@/lib/apiError";
import { buildPanel } from "@/lib/stocks/factorLab";
import { findAnalogs } from "@/lib/stocks/eventStudy";
import { fetchPx, readyPanel } from "@/server/factorData";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const code = (req.nextUrl.searchParams.get("code") ?? "").toUpperCase();
  if (!/^[A-Z]{4}$/.test(code)) return NextResponse.json({ status: "error", error: "Kode saham tidak valid." }, { status: 400 });
  const r = await readyPanel(Date.now() + 35_000);
  if (r.status !== "ready") return NextResponse.json(r);
  const P = buildPanel(r.px);
  let target = r.px.find((p) => p.code === code);
  if (!target) {
    try { target = await fetchPx(code, null); } catch (e) { return NextResponse.json({ status: "error", error: logAndSanitize("stocks-analog", e, `Riwayat ${code} belum bisa diambil. Coba lagi sebentar lagi.`) }); }
  }
  const res = findAnalogs(P, { code, adj: target.adj, vol: target.vol, dates: target.t });
  if (!res) return NextResponse.json({ status: "error", error: `Riwayat ${code} kurang dari 1 tahun, analog belum bisa dicari.` });
  return NextResponse.json({ status: "ready", result: res });
}
