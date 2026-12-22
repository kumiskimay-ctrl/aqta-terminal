/** Laporan keuangan per kuartal: parser, rasio, pertumbuhan, dan kesimpulan. Murni dan deterministik. */
export const LINES = [
  ["rev", "Total pendapatan", "quarterlyTotalRevenue", "is"],
  ["gp", "Laba kotor", "quarterlyGrossProfit", "is"],
  ["op", "Laba usaha", "quarterlyOperatingIncome", "is"],
  ["ebitda", "EBITDA", "quarterlyEBITDA", "is"],
  ["ni", "Laba bersih", "quarterlyNetIncome", "is"],
  ["eps", "EPS dasar", "quarterlyBasicEPS", "is"],
  ["assets", "Total aset", "quarterlyTotalAssets", "bs"],
  ["liab", "Total liabilitas", "quarterlyTotalLiabilitiesNetMinorityInterest", "bs"],
  ["equity", "Total ekuitas", "quarterlyStockholdersEquity", "bs"],
  ["cash", "Kas dan setara kas", "quarterlyCashAndCashEquivalents", "bs"],
  ["debt", "Total utang", "quarterlyTotalDebt", "bs"],
  ["cfo", "Arus kas operasi", "quarterlyOperatingCashFlow", "cf"],
  ["capex", "Belanja modal", "quarterlyCapitalExpenditure", "cf"],
  ["fcf", "Arus kas bebas", "quarterlyFreeCashFlow", "cf"],
] as const;
export type LineId = (typeof LINES)[number][0];
export interface QRow { date: string; v: Partial<Record<LineId, number>> }

/** Respons fundamentals-timeseries Yahoo -> baris per tanggal kuartal (terbaru dulu). Nilai kosong dilewati. */
export function parseTimeseries(json: unknown): QRow[] {
  const res = (json as { timeseries?: { result?: Record<string, unknown>[] } })?.timeseries?.result ?? [];
  const by = new Map<string, QRow>();
  for (const r of res) {
    const type = (r.meta as { type?: string[] } | undefined)?.type?.[0]; if (!type) continue;
    const line = LINES.find((l) => l[2] === type); if (!line) continue;
    const arr = (r[type] as { asOfDate?: string; periodType?: string; reportedValue?: { raw?: number } }[] | undefined) ?? [];
    for (const p of arr) {
      const raw = p?.reportedValue?.raw; if (!p?.asOfDate || typeof raw !== "number" || !Number.isFinite(raw)) continue;
      if (p.periodType && p.periodType !== "3M") continue;
      const row = by.get(p.asOfDate) ?? by.set(p.asOfDate, { date: p.asOfDate, v: {} }).get(p.asOfDate)!; row.v[line[0]] = raw;
    }
  }
  return [...by.values()].sort((a, b) => b.date.localeCompare(a.date));
}
export const qLabel = (date: string) => { const m = Number(date.slice(5, 7)); return `Q${Math.ceil(m / 3)} ${date.slice(0, 4)}`; };
const g = (a: number | undefined, b: number | undefined) => (a != null && b != null && b !== 0 ? (a - b) / Math.abs(b) : null);

export interface QAnalysis {
  latest: string; quarters: number;
  revYoY: number | null; niYoY: number | null; revQoQ: number | null; niQoQ: number | null;
  gm: number | null; gmPrev: number | null; om: number | null; omPrev: number | null; nm: number | null; nmPrev: number | null;
  roeTtm: number | null; de: number | null; cfoNi: number | null; ttm: { rev: number | null; ni: number | null };
  turnaround: "rugi→laba" | "laba→rugi" | null; streakUp: number;
  points: { tone: "bagus" | "waspada" | "info"; text: string }[]; conclusion: string;
}
export function analyzeQuarters(rows: QRow[]): QAnalysis | null {
  if (rows.length < 2) return null; const c = rows[0], p = rows[1], y = rows.find((r) => Number(r.date.slice(0, 4)) === Number(c.date.slice(0, 4)) - 1 && r.date.slice(5, 7) === c.date.slice(5, 7));
  const margin = (r: QRow | undefined, k: "gp" | "op" | "ni") => (r && r.v[k] != null && r.v.rev ? r.v[k]! / r.v.rev : null);
  const t4 = rows.slice(0, 4); const sum = (k: LineId) => (t4.length === 4 && t4.every((r) => r.v[k] != null) ? t4.reduce((a, r) => a + r.v[k]!, 0) : null);
  const niT = sum("ni"), revT = sum("rev");
  const eq = c.v.equity ?? null; const roe = niT != null && eq && eq > 0 ? niT / eq : null;
  const de = c.v.debt != null && eq && eq > 0 ? c.v.debt / eq : c.v.liab != null && eq && eq > 0 ? c.v.liab / eq : null;
  const cfoT = sum("cfo"); const cfoNi = cfoT != null && niT != null && niT > 0 ? cfoT / niT : null;
  let streak = 0; for (let i = 0; i + 1 < rows.length; i++) { const a = rows[i].v.ni, b = rows[i + 1].v.ni; if (a != null && b != null && a > b) streak++; else break; }
  const a: QAnalysis = { latest: c.date, quarters: rows.length, revYoY: g(c.v.rev, y?.v.rev), niYoY: g(c.v.ni, y?.v.ni), revQoQ: g(c.v.rev, p.v.rev), niQoQ: g(c.v.ni, p.v.ni), gm: margin(c, "gp"), gmPrev: margin(y ?? p, "gp"), om: margin(c, "op"), omPrev: margin(y ?? p, "op"), nm: margin(c, "ni"), nmPrev: margin(y ?? p, "ni"), roeTtm: roe, de, cfoNi, ttm: { rev: revT, ni: niT },
    turnaround: c.v.ni != null && y?.v.ni != null ? (c.v.ni > 0 && y.v.ni < 0 ? "rugi→laba" : c.v.ni < 0 && y.v.ni > 0 ? "laba→rugi" : null) : null, streakUp: streak, points: [], conclusion: "" };
  const pt = (tone: "bagus" | "waspada" | "info", text: string) => a.points.push({ tone, text });
  const P = (x: number) => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)}%`;
  if (a.revYoY != null) pt(a.revYoY > 0.1 ? "bagus" : a.revYoY < -0.05 ? "waspada" : "info", `Pendapatan ${P(a.revYoY)} dibanding kuartal sama tahun lalu${a.revQoQ != null ? `, ${P(a.revQoQ)} dibanding kuartal sebelumnya` : ""}.`);
  if (a.turnaround === "rugi→laba") pt("bagus", "Berbalik dari rugi ke laba dibanding setahun lalu.");
  else if (a.turnaround === "laba→rugi") pt("waspada", "Berbalik dari laba ke rugi dibanding setahun lalu.");
  else if (a.niYoY != null) pt(a.niYoY > 0.15 ? "bagus" : a.niYoY < -0.15 ? "waspada" : "info", `Laba bersih ${P(a.niYoY)} dibanding kuartal sama tahun lalu.`);
  if (streak >= 2) pt("bagus", `Laba bersih naik ${streak} kuartal berturut-turut.`);
  if (a.nm != null && a.nmPrev != null) { const d = a.nm - a.nmPrev; pt(d > 0.01 ? "bagus" : d < -0.01 ? "waspada" : "info", `Margin bersih ${(a.nm * 100).toFixed(1)}% (${d >= 0 ? "naik" : "turun"} ${(Math.abs(d) * 100).toFixed(1)} poin dari pembanding).`); }
  if (a.gm != null && a.gmPrev != null && Math.abs(a.gm - a.gmPrev) > 0.01) pt(a.gm > a.gmPrev ? "bagus" : "waspada", `Margin kotor ${a.gm > a.gmPrev ? "membaik" : "menyempit"} menjadi ${(a.gm * 100).toFixed(1)}%.`);
  if (roe != null) pt(roe > 0.15 ? "bagus" : roe < 0.05 ? "waspada" : "info", `ROE 4 kuartal terakhir ${(roe * 100).toFixed(1)}%.`);
  if (cfoNi != null) pt(cfoNi >= 1 ? "bagus" : cfoNi < 0.6 ? "waspada" : "info", `Arus kas operasi ${cfoNi.toFixed(2)}× laba bersih (4 kuartal).`);
  if (de != null) pt(de < 1 ? "bagus" : de > 2 ? "waspada" : "info", `Utang ${de.toFixed(2)}× ekuitas.`);
  const good = a.points.filter((x) => x.tone === "bagus").length, bad = a.points.filter((x) => x.tone === "waspada").length;
  a.conclusion = `${good} poin positif dan ${bad} poin waspada dari ${a.points.length} yang bisa dinilai. ` + (good >= bad + 2 ? "Kinerja operasional condong membaik." : bad >= good + 2 ? "Kinerja operasional condong memburuk; telaah penyebabnya sebelum menilai harga." : "Gambarannya campuran; satu kuartal belum cukup untuk menyimpulkan arah.");
  return a;
}
