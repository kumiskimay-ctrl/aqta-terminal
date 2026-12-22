/** Insider/whale flow dari data KSEI pemegang >5%: perubahan kepemilikan bulan ini vs sebelumnya. Murni, tiap angka punya sumber (KSEI). */
export interface OwnRow { c: string; i: string; s: "L" | "A" | ""; d: string; sh: number; pct: number | null; psh: number | null; ppct: number | null }
export interface InsEvent { code: string; holder: string; status: "L" | "A" | ""; domicile: string; action: "BUY" | "SELL" | "BARU"; delta: number; estValue: number | null; prevPct: number | null; curPct: number | null; prevSh: number; curSh: number }
export interface StockAgg { code: string; netValue: number; buyValue: number; sellValue: number; buyers: number; sellers: number; cluster: boolean; events: number }
export interface HolderAgg { holder: string; status: "L" | "A" | ""; netValue: number; stocks: { code: string; delta: number; estValue: number | null }[] }
export interface InsiderOut {
  events: InsEvent[]; byStock: StockAgg[]; byHolder: HolderAgg[];
  totals: { buy: number; sell: number; net: number; foreignNet: number; localNet: number; events: number; stocks: number; holders: number; unpriced: number };
  conclusion: { headline: string; points: string[] };
}
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
void mean;
const fmt = (v: number) => { const a = Math.abs(v); return `${v < 0 ? "-" : ""}Rp${a >= 1e12 ? (a / 1e12).toFixed(2) + " T" : a >= 1e9 ? (a / 1e9).toFixed(1) + " M" : (a / 1e6).toFixed(0) + " jt"}`; };

export function insiderFlow(rows: OwnRow[], price: Map<string, number>, opts: { minValue?: number } = {}): InsiderOut {
  const events: InsEvent[] = []; let unpriced = 0;
  for (const r of rows) {
    if (r.psh == null) continue; const delta = r.sh - r.psh; if (delta === 0) continue;
    const p = price.get(r.c) ?? null; if (p == null) unpriced++;
    events.push({ code: r.c, holder: r.i, status: r.s, domicile: r.d, action: r.psh === 0 ? "BARU" : delta > 0 ? "BUY" : "SELL", delta, estValue: p == null ? null : Math.abs(delta) * p * (delta < 0 ? -1 : 1), prevPct: r.ppct, curPct: r.pct, prevSh: r.psh, curSh: r.sh });
  }
  const ev = events.filter((e) => e.estValue == null || Math.abs(e.estValue) >= (opts.minValue ?? 0)).sort((a, b) => Math.abs(b.estValue ?? 0) - Math.abs(a.estValue ?? 0));
  const bs = new Map<string, StockAgg>(), bh = new Map<string, HolderAgg>();
  for (const e of ev) {
    const v = e.estValue ?? 0; const s = bs.get(e.code) ?? bs.set(e.code, { code: e.code, netValue: 0, buyValue: 0, sellValue: 0, buyers: 0, sellers: 0, cluster: false, events: 0 }).get(e.code)!;
    s.netValue += v; s.events++; if (e.delta > 0) { s.buyValue += v; s.buyers++; } else { s.sellValue += -v; s.sellers++; }
    const h = bh.get(e.holder) ?? bh.set(e.holder, { holder: e.holder, status: e.status, netValue: 0, stocks: [] }).get(e.holder)!; h.netValue += v; h.stocks.push({ code: e.code, delta: e.delta, estValue: e.estValue });
  }
  for (const s of bs.values()) s.cluster = s.buyers >= 2 && s.sellers === 0;
  const byStock = [...bs.values()].sort((a, b) => Math.abs(b.netValue) - Math.abs(a.netValue)), byHolder = [...bh.values()].sort((a, b) => Math.abs(b.netValue) - Math.abs(a.netValue));
  const buy = ev.filter((e) => (e.estValue ?? 0) > 0).reduce((a, e) => a + e.estValue!, 0), sell = -ev.filter((e) => (e.estValue ?? 0) < 0).reduce((a, e) => a + e.estValue!, 0);
  const fN = ev.filter((e) => e.status === "A").reduce((a, e) => a + (e.estValue ?? 0), 0), lN = ev.filter((e) => e.status === "L").reduce((a, e) => a + (e.estValue ?? 0), 0);
  const totals = { buy, sell, net: buy - sell, foreignNet: fN, localNet: lN, events: ev.length, stocks: bs.size, holders: bh.size, unpriced };
  const points: string[] = []; let headline = "Belum ada perubahan kepemilikan >5% yang bisa dinilai.";
  if (ev.length) {
    const tilt = buy + sell > 0 ? (buy - sell) / (buy + sell) : 0;
    headline = tilt > 0.2 ? "Pemegang besar condong menambah posisi." : tilt < -0.2 ? "Pemegang besar condong mengurangi posisi." : "Pemegang besar seimbang antara menambah dan mengurangi.";
    points.push(`${ev.length} perubahan di ${bs.size} saham oleh ${bh.size} pemegang. Beli ${fmt(buy)}, jual ${fmt(sell)}, bersih ${fmt(buy - sell)} (perkiraan: selisih lembar × harga sekarang).`);
    points.push(`Asing bersih ${fmt(fN)}, lokal bersih ${fmt(lN)}.`);
    const topB = byStock.filter((s) => s.netValue > 0).slice(0, 3), topS = [...byStock].reverse().filter((s) => s.netValue < 0).sort((a, b) => a.netValue - b.netValue).slice(0, 3);
    if (topB.length) points.push(`Akumulasi bersih terbesar: ${topB.map((s) => `${s.code} (${fmt(s.netValue)})`).join(", ")}.`);
    if (topS.length) points.push(`Pengurangan bersih terbesar: ${topS.map((s) => `${s.code} (${fmt(s.netValue)})`).join(", ")}.`);
    const cl = byStock.filter((s) => s.cluster); if (cl.length) points.push(`Pembelian berkelompok (≥2 pemegang menambah, tanpa yang menjual): ${cl.slice(0, 5).map((s) => s.code).join(", ")}.`);
    const act = byHolder.filter((h) => h.stocks.length >= 3); if (act.length) points.push(`Pemegang paling aktif lintas saham: ${act.slice(0, 3).map((h) => `${h.holder.slice(0, 24)} (${h.stocks.length} saham)`).join(", ")}.`);
    if (unpriced) points.push(`${unpriced} perubahan tidak dinilai karena harga saham tidak tersedia.`);
  }
  return { events: ev, byStock, byHolder, totals, conclusion: { headline, points } };
}
