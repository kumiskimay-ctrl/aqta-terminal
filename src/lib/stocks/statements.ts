/**
 * Laporan keuangan terstruktur dari data kuartalan: tren, rasio, pemeriksaan kualitas, dan kesimpulan awam.
 * Murni dan deterministik. Pemeriksaan yang datanya tidak ada dilewati (bukan dihitung nol) dan menurunkan "cakupan".
 */
import type { LineId, QRow } from "./quarterly";

export type Level = "ok" | "warn" | "bad" | "na";
export interface Check { id: string; name: string; level: Level; text: string; weight: number; plain: string }
export interface Series { dates: string[]; v: Partial<Record<LineId, (number | null)[]>>; nm: (number | null)[]; gm: (number | null)[]; om: (number | null)[]; ttmNi: (number | null)[]; ttmRev: (number | null)[] }
export interface Statements {
  latest: string; quarters: number; series: Series; checks: Check[]; score: number | null; coverage: number; stance: "Sehat" | "Cukup" | "Lemah" | "Data kurang";
  kpi: { ttmRev: number | null; ttmNi: number | null; nm: number | null; roe: number | null; der: number | null; cfoNi: number | null; netDebtEbitda: number | null; fcfTtm: number | null };
  summary: string; strengths: string[]; risks: string[];
}
const ok = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const P = (x: number) => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)}%`;
const idr = (v: number) => { const a = Math.abs(v), s = v < 0 ? "-" : ""; return a >= 1e12 ? `${s}Rp${(a / 1e12).toFixed(1)} T` : a >= 1e9 ? `${s}Rp${(a / 1e9).toFixed(1)} M` : `${s}Rp${(a / 1e6).toFixed(0)} jt`; };

export function analyzeStatements(rowsDesc: QRow[]): Statements | null {
  const rows = [...rowsDesc].sort((a, b) => a.date.localeCompare(b.date)); const n = rows.length; if (n < 2) return null;
  const col = (k: LineId) => rows.map((r) => (ok(r.v[k]) ? (r.v[k] as number) : null));
  const keys: LineId[] = ["rev", "gp", "op", "ebitda", "ni", "assets", "liab", "equity", "cash", "debt", "cfo", "capex", "fcf"];
  const v: Series["v"] = Object.fromEntries(keys.map((k) => [k, col(k)]));
  const ratio = (a: (number | null)[], b: (number | null)[]) => a.map((x, i) => (ok(x) && ok(b[i]) && b[i] !== 0 ? x / (b[i] as number) : null));
  const ttm = (a: (number | null)[]) => a.map((_, i) => { if (i < 3) return null; const w = a.slice(i - 3, i + 1); return w.every(ok) ? (w as number[]).reduce((s, x) => s + x, 0) : null; });
  const ttmNi = ttm(v.ni!), ttmRev = ttm(v.rev!), last = n - 1;
  const sumT = (k: LineId) => ttm(v[k]!)[last];
  const kpi = { ttmRev: ttmRev[last], ttmNi: ttmNi[last], nm: ratio(v.ni!, v.rev!)[last], roe: null as number | null, der: null as number | null, cfoNi: null as number | null, netDebtEbitda: null as number | null, fcfTtm: null as number | null };
  const eq = v.equity![last], debt = v.debt![last], liab = v.liab![last], cash = v.cash![last], assets = v.assets![last];
  if (ok(kpi.ttmNi) && ok(eq) && eq > 0) kpi.roe = kpi.ttmNi / eq;
  if (ok(eq) && eq > 0) kpi.der = ok(debt) ? debt / eq : ok(liab) ? liab / eq : null;
  const cfoT = sumT("cfo"), ebT = sumT("ebitda"), capT = sumT("capex"), fcfT = sumT("fcf");
  if (ok(cfoT) && ok(kpi.ttmNi) && kpi.ttmNi > 0) kpi.cfoNi = cfoT / kpi.ttmNi;
  if (ok(ebT) && ebT > 0 && ok(debt)) kpi.netDebtEbitda = (debt - (ok(cash) ? cash : 0)) / ebT;
  kpi.fcfTtm = ok(fcfT) ? fcfT : ok(cfoT) && ok(capT) ? cfoT - Math.abs(capT) : null;

  const checks: Check[] = []; const add = (id: string, name: string, weight: number, level: Level, text: string, plain: string) => checks.push({ id, name, weight, level, text, plain });
  const yoyIdx = last - 4;
  // 1 pertumbuhan pendapatan
  { const a = v.rev![last], b = yoyIdx >= 0 ? v.rev![yoyIdx] : null;
    if (ok(a) && ok(b) && b > 0) { const g = a / b - 1; add("rev", "Pertumbuhan pendapatan", 1.5, g > 0.08 ? "ok" : g < -0.05 ? "bad" : "warn", `Pendapatan kuartal terbaru ${P(g)} dibanding setahun lalu.`, g > 0.08 ? "Penjualan perusahaan tumbuh." : g < -0.05 ? "Penjualan menyusut dibanding tahun lalu." : "Penjualan hampir datar."); }
    else add("rev", "Pertumbuhan pendapatan", 1.5, "na", "Butuh minimal 5 kuartal.", "Data belum cukup."); }
  // 2 konsistensi laba
  { const w = v.ni!.slice(-4).filter(ok) as number[];
    if (w.length >= 4) { const pos = w.filter((x) => x > 0).length; add("prof", "Konsistensi laba", 1.5, pos === 4 ? "ok" : pos >= 2 ? "warn" : "bad", `${pos} dari 4 kuartal terakhir untung.`, pos === 4 ? "Untung terus dalam setahun terakhir." : pos >= 2 ? "Untung-rugi bergantian." : "Lebih sering rugi."); }
    else add("prof", "Konsistensi laba", 1.5, "na", "Butuh 4 kuartal.", "Data belum cukup."); }
  // 3 margin bersih
  { const m = ratio(v.ni!, v.rev!), a = m[last], b = yoyIdx >= 0 ? m[yoyIdx] : m[last - 1];
    if (ok(a) && ok(b)) { const d = a - b; add("nm", "Margin bersih", 1, d > 0.01 ? "ok" : d < -0.015 ? "warn" : "ok", `Margin bersih ${(a * 100).toFixed(1)}% (${d >= 0 ? "naik" : "turun"} ${(Math.abs(d) * 100).toFixed(1)} poin).`, d > 0.01 ? "Untung per rupiah penjualan membaik." : d < -0.015 ? "Untung per rupiah penjualan menipis." : "Margin stabil."); }
    else add("nm", "Margin bersih", 1, "na", "Data margin tidak lengkap.", "Data belum cukup."); }
  // 4 kualitas laba
  if (ok(kpi.cfoNi)) add("cfo", "Kualitas laba (kas vs laba)", 2, kpi.cfoNi >= 0.8 ? "ok" : kpi.cfoNi < 0.5 ? "bad" : "warn", `Arus kas operasi ${kpi.cfoNi.toFixed(2)}x laba bersih (4 kuartal).`, kpi.cfoNi >= 0.8 ? "Laba didukung uang tunai yang nyata." : kpi.cfoNi < 0.5 ? "Laba di atas kertas jauh lebih besar dari kas yang masuk." : "Kas yang masuk sedikit di bawah laba.");
  else add("cfo", "Kualitas laba (kas vs laba)", 2, "na", "Arus kas atau laba (harus positif) tidak tersedia.", "Data belum cukup.");
  // 5 akrual
  { const a = ok(cfoT) && ok(kpi.ttmNi) && ok(assets) && assets > 0 ? (kpi.ttmNi - cfoT) / assets : null;
    if (a != null) add("acc", "Akrual (laba tanpa kas)", 1, a > 0.1 ? "bad" : a > 0.05 ? "warn" : "ok", `Selisih laba dan kas ${(a * 100).toFixed(1)}% dari total aset.`, a > 0.1 ? "Porsi laba yang belum jadi kas besar; waspadai kualitas laba." : "Selisih laba dan kas wajar.");
    else add("acc", "Akrual (laba tanpa kas)", 1, "na", "Data aset atau kas tidak lengkap.", "Data belum cukup."); }
  // 6 utang
  if (ok(kpi.der)) add("der", "Beban utang", 1.5, kpi.der < 1 ? "ok" : kpi.der > 2.5 ? "bad" : "warn", `${kpi.der.toFixed(2)}x ekuitas${ok(kpi.netDebtEbitda) ? `; utang bersih ${kpi.netDebtEbitda.toFixed(1)}x EBITDA` : ""}.`, kpi.der < 1 ? "Utang ringan dibanding modal sendiri." : kpi.der > 2.5 ? "Utang berat dibanding modal sendiri." : "Utang sedang.");
  else add("der", "Beban utang", 1.5, "na", "Ekuitas atau utang tidak tersedia.", "Data belum cukup.");
  if (ok(kpi.netDebtEbitda)) add("nde", "Kemampuan melunasi utang", 1, kpi.netDebtEbitda < 0 ? "ok" : kpi.netDebtEbitda < 2.5 ? "ok" : kpi.netDebtEbitda > 4.5 ? "bad" : "warn", kpi.netDebtEbitda < 0 ? "Kas melebihi utang (utang bersih negatif)." : `Utang bersih ${kpi.netDebtEbitda.toFixed(1)}x EBITDA tahunan.`, kpi.netDebtEbitda < 2.5 ? "Utang bisa dilunasi dari laba operasi dalam beberapa tahun." : kpi.netDebtEbitda > 4.5 ? "Butuh lebih dari 4 tahun laba operasi untuk melunasi utang bersih." : "Beban utang perlu dipantau.");
  // 7 kas
  if (ok(cash) && ok(debt) && debt > 0) { const r = cash / debt; add("cash", "Bantalan kas", 0.75, r >= 0.5 ? "ok" : r < 0.15 ? "bad" : "warn", `Kas ${(r * 100).toFixed(0)}% dari total utang.`, r >= 0.5 ? "Kas tebal." : r < 0.15 ? "Kas tipis dibanding utang." : "Kas cukup."); }
  // 8 ROE
  if (ok(kpi.roe)) add("roe", "Imbal hasil modal (ROE)", 1.25, kpi.roe > 0.12 ? "ok" : kpi.roe < 0.05 ? "bad" : "warn", `ROE 4 kuartal ${(kpi.roe * 100).toFixed(1)}%.`, kpi.roe > 0.12 ? "Modal pemegang saham bekerja efisien." : kpi.roe < 0.05 ? "Hasil atas modal rendah." : "Hasil atas modal sedang.");
  else add("roe", "Imbal hasil modal (ROE)", 1.25, "na", "Butuh 4 kuartal dan ekuitas positif.", "Data belum cukup.");
  // 9 FCF
  if (ok(kpi.fcfTtm)) add("fcf", "Arus kas bebas", 1.25, kpi.fcfTtm > 0 ? "ok" : "bad", `Arus kas bebas 4 kuartal ${idr(kpi.fcfTtm)}.`, kpi.fcfTtm > 0 ? "Setelah investasi, masih ada kas tersisa." : "Kas operasi tidak cukup menutup investasi.");
  // 10 capex
  if (ok(cfoT) && cfoT > 0 && ok(capT)) { const r = Math.abs(capT) / cfoT; add("capex", "Intensitas investasi", 0.75, r > 1.3 ? "warn" : "ok", `Belanja modal ${(r * 100).toFixed(0)}% dari kas operasi.`, r > 1.3 ? "Investasi melebihi kas operasi; dibiayai utang atau kas lama." : "Investasi masih dalam batas kas operasi."); }

  const real = checks.filter((c) => c.level !== "na"), tw = checks.reduce((s, c) => s + c.weight, 0), aw = real.reduce((s, c) => s + c.weight, 0);
  const pts = real.reduce((s, c) => s + c.weight * (c.level === "ok" ? 1 : c.level === "warn" ? 0.5 : 0), 0);
  const coverage = tw ? aw / tw : 0, score = aw > 0 ? Math.round((pts / aw) * 100) : null;
  const stance = coverage < 0.4 || score == null ? "Data kurang" : score >= 70 ? "Sehat" : score >= 45 ? "Cukup" : "Lemah";
  const strengths = real.filter((c) => c.level === "ok").map((c) => c.plain), risks = real.filter((c) => c.level === "bad" || c.level === "warn").map((c) => c.plain);
  const summary = stance === "Data kurang" ? "Data laporan belum cukup untuk menyimpulkan." : `Kesehatan laporan ${stance.toLowerCase()} (${score}/100): ${strengths.length} aspek kuat, ${risks.length} perlu diwaspadai.${ok(kpi.ttmNi) ? ` Laba bersih 4 kuartal terakhir ${idr(kpi.ttmNi)}.` : ""}`;
  return { latest: rows[last].date, quarters: n, series: { dates: rows.map((r) => r.date), v, nm: ratio(v.ni!, v.rev!), gm: ratio(v.gp!, v.rev!), om: ratio(v.op!, v.rev!), ttmNi, ttmRev }, checks, score, coverage, stance, kpi, summary, strengths, risks };
}
