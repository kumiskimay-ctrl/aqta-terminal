/**
 * Janji manajemen otomatis: target berangka dibaca dari dokumen resmi (paparan publik, laporan tahunan),
 * realisasi dicocokkan dengan laporan keuangan kuartalan untuk metrik yang bisa dihitung (pendapatan, laba bersih, EBITDA, capex).
 * Metrik lain tetap tampil sebagai janji tanpa nilai, dan tidak masuk skor (bukan dihitung nol).
 */
import type { QRow, LineId } from "./quarterly";
import type { Candidate, DocType, PromiseItem } from "./promises";

export interface AutoPromise extends Candidate { docTitle: string; docKind: string; docAt: number; docUrl: string }
const LINE: Record<string, LineId> = { Pendapatan: "rev", "Laba bersih": "ni", EBITDA: "ebitda", Capex: "capex" };
const DOC_TYPE: Record<string, DocType> = { paparan: "Public Expose", tahunan: "Laporan tahunan" };

/** Jumlah 4 kuartal tahun buku Y; null bila kuartalnya tidak lengkap. */
export function annualSum(rows: QRow[], line: LineId, year: number): number | null {
  const q = rows.filter((r) => r.date.startsWith(String(year)) && typeof r.v[line] === "number");
  const months = new Set(q.map((r) => r.date.slice(5, 7)));
  if (months.size < 4 || q.length < 4) return null;
  return q.reduce((s, r) => s + (r.v[line] as number), 0);
}

export function autoItems(code: string, list: AutoPromise[], rows: QRow[]): PromiseItem[] {
  const seen = new Set<string>(), out: PromiseItem[] = [];
  for (const c of [...list].sort((a, b) => b.docAt - a.docAt)) {
    const key = `${c.metric}|${c.year}|${c.kind === "milestone" ? c.quote : ""}`;
    if (seen.has(key)) continue; seen.add(key);
    let actual: number | null = null, actualSource = "";
    const line = LINE[c.metric];
    if (line && c.kind !== "milestone" && c.unit === "Rp" && c.target != null && c.target > 0) {
      const sum = annualSum(rows, line, c.year);
      if (sum != null) {
        const v = line === "capex" ? Math.abs(sum) : sum, ratio = v / (c.targetHigh ?? c.target);
        if (ratio > 0.02 && ratio < 50) { actual = v; actualSource = `Laporan keuangan kuartalan ${c.year} (jumlah 4 kuartal, sumber Yahoo, tidak resmi)`; }
      }
    }
    out.push({ id: `${code}-${out.length}`, code, metric: c.metric, kind: c.kind, target: c.target, targetHigh: c.targetHigh, unit: c.unit, year: c.year, source: { type: DOC_TYPE[c.docKind] ?? "Keterbukaan informasi", title: c.docTitle, date: new Date(c.docAt).toISOString().slice(0, 10), url: c.docUrl, quote: c.quote }, actual, milestone: null, actualSource, revised: null });
  }
  return out;
}
