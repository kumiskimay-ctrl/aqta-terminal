/**
 * Deteksi pola akumulasi/distribusi, "bandarmology" dan perilaku ritel dari data NYATA yang tersedia:
 * harga+volume harian (Yahoo) dan ringkasan harian IDX (frekuensi, nilai, beli/jual asing).
 * Ini deteksi POLA, bukan data identitas pelaku: IDX tidak menerbitkan broker per saham secara gratis.
 */
import type { Px } from "./factorLab";

export interface FlowRow { date: string; close: number; volume: number; value: number; freq: number; fBuy: number; fSell: number }
export type Label = "Akumulasi" | "Distribusi" | "Netral";
export interface SignalRow {
  code: string; sector: string | null; label: Label; accPts: number; distPts: number; reasons: string[];
  ret20: number; pos60: number; netVol20: number; absorption: number; foreignNet20: number | null; avgTrade: number | null; tradeSizePct: number | null;
  bandar: boolean; retail: boolean; volSpike5: number; price: number;
}
const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);

export function stockSignal(p: Px, flow: FlowRow[], tradeSizePct: number | null): SignalRow | null {
  const n = p.c.length; if (n < 80) return null;
  const i = n - 1, W = 20;
  let up = 0, down = 0;
  for (let j = i - W + 1; j <= i; j++) { const r = p.c[j] - p.c[j - 1]; if (r > 0) up += p.vol[j]; else if (r < 0) down += p.vol[j]; }
  const tot = up + down; if (!(tot > 0)) return null;
  const netVol20 = (up - down) / tot;
  const avg60 = mean(p.vol.slice(i - 59, i + 1));
  let absorption = 0;
  for (let j = i - W + 1; j <= i; j++) if (p.vol[j] > 1.8 * avg60 && Math.abs(p.c[j] / p.c[j - 1] - 1) < 0.01) absorption++;
  const ret20 = p.c[i] / p.c[i - W] - 1;
  const hi = Math.max(...p.c.slice(i - 59, i + 1)), lo = Math.min(...p.c.slice(i - 59, i + 1));
  const pos60 = hi > lo ? (p.c[i] - lo) / (hi - lo) : 0.5;
  const volSpike5 = mean(p.vol.slice(i - 4, i + 1)) / avg60;
  const ret5 = p.c[i] / p.c[i - 5] - 1;
  const f = flow.slice(-20);
  const fTot = f.reduce((s, r) => s + r.volume, 0);
  const foreignNet20 = f.length >= 10 && fTot > 0 ? f.reduce((s, r) => s + (r.fBuy - r.fSell), 0) / fTot : null;
  const f5 = flow.slice(-5);
  const avgTrade = f5.length >= 3 && f5.reduce((s, r) => s + r.freq, 0) > 0 ? f5.reduce((s, r) => s + r.value, 0) / f5.reduce((s, r) => s + r.freq, 0) : null;

  const reasons: string[] = []; let acc = 0, dist = 0;
  if (netVol20 > 0.2) { acc += 2; reasons.push(`Volume hari naik jauh lebih besar dari hari turun (selisih ${(netVol20 * 100).toFixed(0)}%)`); }
  if (netVol20 < -0.2) { dist += 2; reasons.push(`Volume hari turun lebih besar dari hari naik (selisih ${(netVol20 * 100).toFixed(0)}%)`); }
  if (absorption >= 2 && Math.abs(ret20) < 0.05 && pos60 < 0.7) { acc += 2; reasons.push(`${absorption} hari volume sangat besar tapi harga nyaris diam, pola penyerapan barang`); }
  if (absorption >= 2 && pos60 >= 0.75) { dist += 2; reasons.push(`${absorption} hari volume sangat besar di dekat harga tertinggi, pola pelepasan barang`); }
  if (pos60 > 0.75 && netVol20 < 0) { dist += 2; reasons.push("Harga di dekat puncak 3 bulan tetapi volume tidak mendukung"); }
  if (foreignNet20 != null && foreignNet20 > 0.02) { acc += 1; reasons.push(`Asing beli bersih ${(foreignNet20 * 100).toFixed(1)}% dari volume 20 hari`); }
  if (foreignNet20 != null && foreignNet20 < -0.02) { dist += 1; reasons.push(`Asing jual bersih ${(Math.abs(foreignNet20) * 100).toFixed(1)}% dari volume 20 hari`); }
  const label: Label = acc >= 4 && acc > dist ? "Akumulasi" : dist >= 4 && dist > acc ? "Distribusi" : "Netral";
  const bandar = absorption >= 2 && tradeSizePct != null && tradeSizePct >= 0.7 && label !== "Distribusi";
  const retail = tradeSizePct != null && tradeSizePct <= 0.3 && volSpike5 > 1.5 && ret5 > 0.05 && (foreignNet20 == null || foreignNet20 <= 0);
  return { code: p.code, sector: p.sector, label, accPts: acc, distPts: dist, reasons, ret20, pos60, netVol20, absorption, foreignNet20, avgTrade, tradeSizePct, bandar, retail, volSpike5, price: p.c[i] };
}

export function scanSignals(px: Px[], flowByCode: Map<string, FlowRow[]>): SignalRow[] {
  const trades = px.map((p) => { const f = (flowByCode.get(p.code) ?? []).slice(-5); const fr = f.reduce((s, r) => s + r.freq, 0); return fr > 0 && f.length >= 3 ? f.reduce((s, r) => s + r.value, 0) / fr : null; });
  const valid = trades.filter((x): x is number => x != null).sort((a, b) => a - b);
  const pct = (x: number | null) => (x == null || valid.length < 20 ? null : valid.filter((v) => v <= x).length / valid.length);
  return px.map((p, k) => stockSignal(p, flowByCode.get(p.code) ?? [], pct(trades[k]))).filter((x): x is SignalRow => !!x);
}
