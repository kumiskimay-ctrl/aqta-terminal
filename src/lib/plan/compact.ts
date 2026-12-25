import { STYLES, type Levels, type Plan, type SignalId, type Style } from "./engine";

/** Ringkasan satu baris untuk papan peringkat: cukup untuk memilih, detail lengkap diambil saat baris dibuka. */
export interface BoardRow {
  symbol: string; sector?: string | null; price: number;
  score: number; bias: Plan["bias"]; confidence: Plan["confidence"];
  signal: { id: SignalId; label: string };
  plans: Record<Style, Pick<Levels, "dir" | "ready" | "entryLo" | "entryHi" | "stop" | "t1" | "rr1" | "riskPct" | "gain1Pct" | "quality">>;
  /** pandangan tiap gaya: sinyal, skor, dan keyakinan berbeda menurut gaya; kolom di atas adalah milik swing */
  by: Record<Style, { score: number; bias: Plan["bias"]; confidence: Plan["confidence"]; signal: { id: SignalId; label: string } }>;
  /** angka kunci untuk gaya jangka panjang: saham (pendapatan YoY, ROE, PER, dividen, utang) atau koin (peringkat, jarak dari puncak, 1 tahun) */
  facts?: { rev?: number | null; roe?: number | null; per?: number | null; dy?: number | null; der?: number | null; rank?: number | null; athChange?: number | null; ch1y?: number | null };
  rsi: number | null; approx: boolean;
  /** jumlah peringatan (likuiditas tipis, free float tipis, utang tinggi, dll) dan teks pertama untuk tooltip */
  warns: number; warnText: string | null;
}
export function toRow(symbol: string, p: Plan, sector?: string | null, facts?: BoardRow["facts"]): BoardRow {
  const pick = (l: Levels) => ({ dir: l.dir, ready: l.ready, entryLo: l.entryLo, entryHi: l.entryHi, stop: l.stop, t1: l.t1, rr1: l.rr1, riskPct: l.riskPct, gain1Pct: l.gain1Pct, quality: l.quality });
  return { symbol, sector, facts, price: p.price, score: p.score, bias: p.bias, confidence: p.confidence, signal: { id: p.signal.id, label: p.signal.label }, by: Object.fromEntries(STYLES.map((st) => [st, { score: p.byStyle[st].score, bias: p.byStyle[st].bias, confidence: p.byStyle[st].confidence, signal: { id: p.byStyle[st].signal.id, label: p.byStyle[st].signal.label } }])) as BoardRow["by"], plans: { harian: pick(p.plans.harian), swing: pick(p.plans.swing), panjang: pick(p.plans.panjang) }, rsi: p.rsi, approx: p.approx, warns: p.notes.filter((n) => n.tone === "warn").length, warnText: p.notes.find((n) => n.tone === "warn")?.text ?? null };
}
