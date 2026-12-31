/** "Jejak Pengendali Terhubung": menyambungkan broker flow dengan kepemilikan resmi, grup usaha, arus asing, pola bandar, dan skor quant. Murni aturan, tiap titik membawa sumbernya. */
import type { InventoryResult, ActionLabel } from "./brokerFlow";

export interface DotsInput {
  stock: string;
  inv: InventoryResult | null; action: { label: ActionLabel; score: number } | null; simulated: boolean;
  owners: { date: string; holders: { i: string; s: "L" | "A" | ""; pct: number | null; delta: number | null }[]; foreignPct: number } | null;
  group: { parents: { code?: string; name?: string }[]; children: { code?: string; name?: string }[] } | null;
  foreign: { net5: number; net10: number } | null;
  signal: { label: string; reasons: string[] } | null;
  quant: { rank: number | null; verdict: string | null; asOf: number | null } | null;
}
export interface Dot { kind: "selaras" | "berlawanan" | "info"; text: string; source: string; asOf?: string }
export interface DotsOut { verdict: "searah positif" | "searah negatif" | "campuran" | "data kurang"; align: number; against: number; dots: Dot[] }

export function connectDots(x: DotsInput): DotsOut {
  const dots: Dot[] = []; let align = 0, against = 0;
  const sim = x.simulated ? " (SIMULASI)" : "";
  const bullish = x.action ? x.action.label === "Acc" || x.action.label === "Big Acc" : null;
  const bearish = x.action ? x.action.label === "Dist" || x.action.label === "Big Dist" : null;
  const ctrl = x.inv?.brokers.filter((b) => b.controller) ?? [];
  if (x.action) dots.push({ kind: bullish ? "selaras" : bearish ? "berlawanan" : "info", text: `Broker Action: ${x.action.label} (skor ${x.action.score.toFixed(2)})${sim}.`, source: "Broker summary per saham" });
  if (ctrl.length) dots.push({ kind: "selaras", text: `Broker pengendali: ${ctrl.map((b) => `${b.broker}${b.type ? ` (${b.type === "F" ? "asing" : b.type === "B" ? "BUMN" : "domestik"})` : ""}`).join(", ")}${sim}. Inventory bersih positif dan sejalan dengan harga.`, source: "Inventory broker" });
  else if (x.inv) dots.push({ kind: "info", text: "Belum ada broker yang memenuhi syarat pengendali.", source: "Inventory broker" });
  const melepas = x.inv?.brokers.filter((b) => b.netLot > 0 && b.last5NetLot < 0 && b.shareOfNetBuy >= 0.1) ?? [];
  if (melepas.length) dots.push({ kind: "berlawanan", text: `${melepas.map((b) => b.broker).join(", ")} memegang inventory besar tetapi 5 hari terakhir mulai melepas.`, source: "Inventory broker" });
  if (x.foreign) {
    const up = x.foreign.net5 > 0, dn = x.foreign.net5 < 0;
    dots.push({ kind: up ? "selaras" : dn ? "berlawanan" : "info", text: `Asing ${up ? "beli" : dn ? "jual" : "netral"} bersih ${Math.abs(x.foreign.net5).toLocaleString("id-ID")} lembar dalam 5 hari (10 hari: ${x.foreign.net10.toLocaleString("id-ID")}).`, source: "Ringkasan Saham IDX" });
    if (ctrl.some((b) => b.type === "D") && dn) dots.push({ kind: "info", text: "Pengendali domestik menyerap saat asing keluar: pola serapan yang perlu dipantau, bukan bukti.", source: "Gabungan" });
  }
  if (x.owners) {
    const up = x.owners.holders.filter((h) => (h.delta ?? 0) > 0), dn = x.owners.holders.filter((h) => (h.delta ?? 0) < 0);
    dots.push({ kind: up.length > dn.length ? "selaras" : dn.length > up.length ? "berlawanan" : "info", text: `Pemegang >5% (data resmi ${x.owners.date}): ${x.owners.holders.slice(0, 3).map((h) => `${h.i.slice(0, 24)} ${h.pct?.toFixed(1) ?? "?"}%`).join("; ")}. Porsi asing ${x.owners.foreignPct.toFixed(1)}%.${up.length || dn.length ? ` Berubah: ${up.length} menambah, ${dn.length} mengurangi.` : ""}`, source: "Data kepemilikan resmi", asOf: x.owners.date });
    if (ctrl.some((b) => b.type === "F") && x.owners.foreignPct < 5) dots.push({ kind: "info", text: "Pengendali asing menumpuk padahal pemegang >5% asing nyaris tidak ada; porsinya masih di bawah ambang pelaporan.", source: "Gabungan" });
  }
  if (x.signal) dots.push({ kind: x.signal.label === "Akumulasi" ? "selaras" : x.signal.label === "Distribusi" ? "berlawanan" : "info", text: `Pola harga-volume: ${x.signal.label}. ${x.signal.reasons.slice(0, 2).join("; ")}.`, source: "Deteksi pola Bandar & ritel" });
  if (x.quant) dots.push({ kind: x.quant.rank != null && x.quant.rank <= 15 ? "selaras" : "info", text: x.quant.rank != null ? `Masuk papan ide Quant di peringkat ${x.quant.rank}. Vonis uji komposit: ${x.quant.verdict ?? "n/a"}.` : `Tidak masuk papan ide Quant. Vonis uji komposit: ${x.quant.verdict ?? "n/a"}.`, source: "Tab Quant" });
  if (x.group && (x.group.parents.length || x.group.children.length)) {
    const names = [...x.group.parents, ...x.group.children].map((g) => g.code ?? g.name).filter(Boolean).slice(0, 6);
    dots.push({ kind: "info", text: `Satu grup usaha dengan ${names.join(", ")}. Periksa apakah saham grup bergerak searah.`, source: "Profil emiten IDX" });
  }
  for (const d of dots) { if (d.kind === "selaras") align++; else if (d.kind === "berlawanan") against++; }
  const n = align + against;
  const verdict: DotsOut["verdict"] = n < 2 ? "data kurang" : align >= against + 2 ? "searah positif" : against >= align + 2 ? "searah negatif" : "campuran";
  return { verdict, align, against, dots };
}
