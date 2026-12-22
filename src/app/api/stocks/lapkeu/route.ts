import { NextResponse, type NextRequest } from "next/server";
import { analyzeStatements } from "@/lib/stocks/statements";
import { loadQuarterly } from "@/server/quarterly";
import { loadVerdict } from "@/server/verdictData";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const TAB: Record<string, string> = { val: "valuasi", flow: "bflow", own: "pemilik", trend: "grafik", stat: "quant", risk: "nilai", qual: "forensik", growth: "nilai" };

/** Laporan keuangan terstruktur + sambungan titik ke alat lain (valuasi, arus, kepemilikan, tren, Quant). */
export async function GET(req: NextRequest) {
  const code = (req.nextUrl.searchParams.get("kode") ?? "").toUpperCase();
  if (!/^[A-Z]{4}$/.test(code)) return NextResponse.json({ error: "Kode saham tidak valid." }, { status: 400 });
  const q = await loadQuarterly(code).catch(() => null);
  const st = q?.rows.length ? analyzeStatements(q.rows) : null;
  if (!q || !st) return NextResponse.json({ status: "empty", code, message: `Sumber gratis belum punya laporan kuartalan ${code} (cakupan emiten IDX di sumber ini terbatas). Tidak ada angka yang dikarang.` });
  const v = await loadVerdict(code).then((x) => x.value).catch(() => null);
  const rel = st.stance === "Sehat" ? 1 : st.stance === "Lemah" ? -1 : 0;
  const dots = (v?.verdict.dims ?? []).filter((d) => d.score != null && d.why.length && d.id !== "growth" && d.id !== "qual").map((d) => {
    const sg = (d.score as number) >= 0.5 ? 1 : (d.score as number) <= -0.5 ? -1 : 0;
    return { kind: sg === 0 || rel === 0 ? "info" : sg === rel ? "selaras" : "berlawanan", text: `${d.name}: ${d.why[0]}`, source: d.source, tab: TAB[d.id] ?? "nilai" };
  });
  const ins = (v?.insider ?? []).filter((x) => x.action).slice(0, 3).map((x) => ({ kind: (x.action === "BUY" ? 1 : -1) === rel ? "selaras" : rel === 0 ? "info" : "berlawanan", text: `Pemegang ${x.name} ${x.action === "BUY" ? "menambah" : "mengurangi"} saham`, source: "KSEI", tab: "insider" }));
  return NextResponse.json({ status: "ready", code, name: v?.name ?? "", sector: v?.sector ?? null, source: q.source, at: q.at, rows: q.rows, st, dots: [...dots, ...ins], stance: v?.verdict.stance ?? null });
}
