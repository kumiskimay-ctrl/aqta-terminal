/**
 * Broker & Flow Intelligence: logika kalkulasi deterministik (tanpa I/O, tanpa tampilan).
 * Satuan: lot = 100 lembar; nilai dalam rupiah. Harga rata-rata = nilai / (lot * 100).
 * Input broker summary per saham per hari (feed EOD CSV/JSON): lihat BrokerRow.
 */
import type { Px } from "./factorLab";

/** t = jenis broker bila feed menyediakannya: F asing, D domestik, B BUMN. bf/sf = frekuensi transaksi beli/jual (opsional). */
export interface BrokerRow { d: string; s: string; b: string; bl: number; bv: number; sl: number; sv: number; bf?: number; sf?: number; t?: "F" | "D" | "B" }
export interface Close { d: string; c: number }
const LOT = 100;
const sum = (a: number[]) => a.reduce((s, x) => s + x, 0);
const mean = (a: number[]) => (a.length ? sum(a) / a.length : NaN);
export function pearson(x: number[], y: number[]): number {
  const n = Math.min(x.length, y.length); if (n < 3) return NaN;
  const mx = mean(x.slice(0, n)), my = mean(y.slice(0, n)); let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : NaN;
}
export const avgPrice = (value: number, lot: number) => (lot > 0 ? value / (lot * LOT) : null);
const inRange = (d: string, a?: string, b?: string) => (!a || d >= a) && (!b || d <= b);

/** Parser CSV: header d,s,b,bl,bv,sl,sv (urutan bebas, juga menerima alias date/stock/broker/buy_lot/buy_val/sell_lot/sell_val). Baris rusak dilewati dan dihitung. */
export function parseBrokerCsv(text: string): { rows: BrokerRow[]; skipped: number } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()); if (!lines.length) return { rows: [], skipped: 0 };
  const alias: Record<string, keyof BrokerRow> = { d: "d", date: "d", tanggal: "d", s: "s", stock: "s", kode: "s", ticker: "s", b: "b", broker: "b", bl: "bl", buy_lot: "bl", blot: "bl", bv: "bv", buy_val: "bv", bval: "bv", sl: "sl", sell_lot: "sl", slot: "sl", sv: "sv", sell_val: "sv", sval: "sv", bf: "bf", buy_freq: "bf", sf: "sf", sell_freq: "sf", t: "t", type: "t", jenis: "t" };
  const head = lines[0].split(",").map((h) => alias[h.trim().toLowerCase()]);
  const need: (keyof BrokerRow)[] = ["d", "s", "b", "bl", "bv", "sl", "sv"];
  if (!need.every((k) => head.includes(k))) return { rows: [], skipped: lines.length - 1 };
  const rows: BrokerRow[] = []; let skipped = 0;
  for (const l of lines.slice(1)) {
    const c = l.split(","); const o: Record<string, string> = {}; head.forEach((k, i) => { if (k) o[k] = (c[i] ?? "").trim(); });
    const r = { d: o.d, s: o.s?.toUpperCase(), b: o.b?.toUpperCase(), bl: Number(o.bl), bv: Number(o.bv), sl: Number(o.sl), sv: Number(o.sv) };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.d) || !r.s || !r.b || ![r.bl, r.bv, r.sl, r.sv].every((x) => Number.isFinite(x) && x >= 0)) { skipped++; continue; }
    const ty = (o.t ?? "").toUpperCase()[0]; const row: BrokerRow = { ...r }; if (ty === "F" || ty === "D" || ty === "B") row.t = ty; for (const k of ["bf", "sf"] as const) { const v = Number(o[k]); if (o[k] !== undefined && o[k] !== "" && Number.isFinite(v) && v >= 0) row[k] = v; }
    rows.push(row);
  }
  return { rows, skipped };
}

// ---------- 1. Inventory & broker pengendali ----------
export interface BrokerInv { broker: string; netLot: number; netVal: number; avgBuy: number | null; avgSell: number | null; shareOfNetBuy: number; corrPrice: number | null; last5NetLot: number; score: number; controller: boolean; series: { d: string; cum: number }[]; seriesVal: { d: string; cum: number }[]; type?: "F" | "D" | "B" }
export interface InventoryResult { stock: string; dates: string[]; closes: number[]; brokers: BrokerInv[]; controllers: string[]; note: string }
export function inventoryByBroker(rows: BrokerRow[], stock: string, closes: Close[], start?: string, end?: string): InventoryResult {
  const R = rows.filter((r) => r.s === stock && inRange(r.d, start, end));
  const dates = [...new Set(R.map((r) => r.d))].sort();
  const px = new Map(closes.map((c) => [c.d, c.c]));
  const useDates = dates.filter((d) => px.has(d));
  const byB = new Map<string, BrokerRow[]>(); for (const r of R) (byB.get(r.b) ?? byB.set(r.b, []).get(r.b)!).push(r);
  const out: BrokerInv[] = [];
  for (const [broker, rs] of byB) {
    const dayNet = new Map<string, number>(); for (const r of rs) dayNet.set(r.d, (dayNet.get(r.d) ?? 0) + r.bl - r.sl);
    let cum = 0; const series = dates.map((d) => ({ d, cum: (cum += dayNet.get(d) ?? 0) }));
    const dayVal = new Map<string, number>(); for (const r of rs) dayVal.set(r.d, (dayVal.get(r.d) ?? 0) + r.bv - r.sv);
    let cv = 0; const seriesVal = dates.map((d) => ({ d, cum: (cv += dayVal.get(d) ?? 0) }));
    const cs = new Map(series.map((x) => [x.d, x.cum]));
    const corr = useDates.length >= 8 ? pearson(useDates.map((d) => cs.get(d)!), useDates.map((d) => px.get(d)!)) : NaN;
    const bl = sum(rs.map((r) => r.bl)), bv = sum(rs.map((r) => r.bv)), sl = sum(rs.map((r) => r.sl)), sv = sum(rs.map((r) => r.sv));
    const last5 = dates.slice(-5); const l5 = sum(last5.map((d) => dayNet.get(d) ?? 0));
    out.push({ broker, netLot: bl - sl, netVal: bv - sv, avgBuy: avgPrice(bv, bl), avgSell: avgPrice(sv, sl), shareOfNetBuy: 0, corrPrice: Number.isFinite(corr) ? corr : null, last5NetLot: l5, score: 0, controller: false, series, seriesVal, type: rs.find((x) => x.t)?.t });
  }
  const totalPos = sum(out.filter((b) => b.netLot > 0).map((b) => b.netLot));
  const maxPos = Math.max(1, ...out.map((b) => b.netLot));
  for (const b of out) {
    b.shareOfNetBuy = b.netLot > 0 && totalPos > 0 ? b.netLot / totalPos : 0;
    b.score = b.netLot > 0 ? 0.6 * (b.netLot / maxPos) + 0.4 * Math.max(0, b.corrPrice ?? 0) : 0;
    b.controller = b.netLot > 0 && b.shareOfNetBuy >= 0.1 && (b.corrPrice ?? 0) > 0.3 && b.last5NetLot >= 0;
  }
  out.sort((a, b) => b.score - a.score);
  return { stock, dates, closes: dates.map((d) => px.get(d) ?? NaN), brokers: out, controllers: out.filter((b) => b.controller).map((b) => b.broker),
    note: useDates.length < 8 ? "Hari dengan harga kurang dari 8, korelasi tidak dihitung dan tidak ada broker yang ditetapkan sebagai pengendali." : "Pengendali: inventory bersih positif (≥10% dari total net buy), korelasi akumulasi dengan harga > 0,3, dan belum melepas dalam 5 hari terakhir. Korelasi bukan bukti sebab-akibat." };
}

// ---------- 2. Broker stalker ----------
export interface StalkRow { stock: string; buyLot: number; sellLot: number; netLot: number; netVal: number; avgBuy: number | null; avgSell: number | null; days: number }
export function brokerStalker(rows: BrokerRow[], broker: string, start?: string, end?: string, top = 15): { buys: StalkRow[]; sells: StalkRow[]; totalNetVal: number } {
  const m = new Map<string, { bl: number; bv: number; sl: number; sv: number; d: Set<string> }>();
  for (const r of rows) if (r.b === broker && inRange(r.d, start, end)) { const a = m.get(r.s) ?? m.set(r.s, { bl: 0, bv: 0, sl: 0, sv: 0, d: new Set() }).get(r.s)!; a.bl += r.bl; a.bv += r.bv; a.sl += r.sl; a.sv += r.sv; a.d.add(r.d); }
  const all: StalkRow[] = [...m].map(([stock, a]) => ({ stock, buyLot: a.bl, sellLot: a.sl, netLot: a.bl - a.sl, netVal: a.bv - a.sv, avgBuy: avgPrice(a.bv, a.bl), avgSell: avgPrice(a.sv, a.sl), days: a.d.size }));
  return { buys: all.filter((x) => x.netVal > 0).sort((a, b) => b.netVal - a.netVal).slice(0, top), sells: all.filter((x) => x.netVal < 0).sort((a, b) => a.netVal - b.netVal).slice(0, top), totalNetVal: sum(all.map((x) => x.netVal)) };
}

// ---------- 3a. Screener fase aliran dana ----------
export type Phase = "Akumulasi Besar" | "Markup" | "Distribusi" | "Mark-down" | "Netral";
export interface PhaseRow { stock: string; phase: Phase; conc3: number; conc5: number; ret: number | null; top3Buy: string[]; top3Sell: string[]; days: number }
export function flowPhases(rows: BrokerRow[], closesBy: Map<string, Close[]>, start?: string, end?: string, thr = 0.15, retThr = 0.05): PhaseRow[] {
  const by = new Map<string, Map<string, number>>();
  const days = new Map<string, Set<string>>();
  for (const r of rows) if (inRange(r.d, start, end)) { const m = by.get(r.s) ?? by.set(r.s, new Map()).get(r.s)!; m.set(r.b, (m.get(r.b) ?? 0) + r.bl - r.sl); (days.get(r.s) ?? days.set(r.s, new Set()).get(r.s)!).add(r.d); }
  const out: PhaseRow[] = [];
  for (const [stock, m] of by) {
    const e = [...m].sort((a, b) => b[1] - a[1]);
    const buy = e.filter((x) => x[1] > 0), sell = e.filter((x) => x[1] < 0).sort((a, b) => a[1] - b[1]);
    const c = (k: number) => { const B = sum(buy.slice(0, k).map((x) => x[1])), S = sum(sell.slice(0, k).map((x) => -x[1])); return B + S > 0 ? (B - S) / (B + S) : 0; };
    const cl = (closesBy.get(stock) ?? []).filter((x) => inRange(x.d, start, end)).sort((a, b) => a.d.localeCompare(b.d));
    const ret = cl.length >= 2 ? cl[cl.length - 1].c / cl[0].c - 1 : null;
    const c3 = c(3), c5 = c(5);
    let phase: Phase = "Netral";
    if (ret != null) { if (c3 > thr && c5 > thr) phase = ret > retThr ? "Markup" : "Akumulasi Besar"; else if (c3 < -thr && c5 < -thr) phase = ret < -retThr ? "Mark-down" : "Distribusi"; }
    out.push({ stock, phase, conc3: c3, conc5: c5, ret, top3Buy: buy.slice(0, 3).map((x) => x[0]), top3Sell: sell.slice(0, 3).map((x) => x[0]), days: days.get(stock)!.size });
  }
  return out;
}

// ---------- 3b. Done detail ----------
export interface Trade { t: string; price: number; lot: number; buyer: string; seller: string; side?: "HAKA" | "HAKI" }
export interface DoneAgg { haka: { lot: number; val: number }; haki: { lot: number; val: number }; inferred: number; buckets: { k: string; haka: number; haki: number }[]; bigLots: Trade[]; crossings: { trade: Trade; reason: string }[]; threshold: number }
/** Sisi transaksi: dipakai dari feed bila ada; bila tidak, ditebak dengan tick rule (harga >= harga sebelumnya = HAKA) dan dihitung sebagai "inferred". */
export function aggregateDone(trades: Trade[], bucket: "hour" | "day" = "hour"): DoneAgg {
  const T = [...trades].sort((a, b) => a.t.localeCompare(b.t));
  let prev = NaN, inferred = 0; const haka = { lot: 0, val: 0 }, haki = { lot: 0, val: 0 };
  const bk = new Map<string, { haka: number; haki: number }>();
  const sided = T.map((x) => { let side = x.side; if (!side) { side = !(x.price < prev) ? "HAKA" : "HAKI"; inferred++; } prev = x.price; return { ...x, side }; });
  for (const x of sided) {
    const v = x.lot * LOT * x.price; const tgt = x.side === "HAKA" ? haka : haki; tgt.lot += x.lot; tgt.val += v;
    const k = bucket === "day" ? x.t.slice(0, 10) : x.t.slice(0, 13); const b = bk.get(k) ?? bk.set(k, { haka: 0, haki: 0 }).get(k)!; if (x.side === "HAKA") b.haka += x.lot; else b.haki += x.lot;
  }
  const lots = sided.map((x) => x.lot).sort((a, b) => a - b); const med = lots.length ? lots[Math.floor(lots.length / 2)] : 0;
  const threshold = Math.max(500, med * 10);
  const bigLots = sided.filter((x) => x.lot >= threshold).sort((a, b) => b.lot - a.lot).slice(0, 30);
  const crossings = sided.filter((x) => x.buyer === x.seller || (x.lot >= threshold && sided.some((y) => y !== x && y.t === x.t && y.price === x.price && y.lot === x.lot && y.buyer === x.seller && y.seller === x.buyer)))
    .map((x) => ({ trade: x, reason: x.buyer === x.seller ? "Pembeli dan penjual broker yang sama" : "Lot besar berpasangan di waktu dan harga sama" })).slice(0, 30);
  return { haka, haki, inferred, buckets: [...bk].sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => ({ k, ...v })), bigLots, crossings, threshold };
}

// ---------- 4. Rotasi sektor, musiman, posisi asing vs domestik (dari data nyata) ----------
export interface RotRow { sector: string; rsRatio: number; rsMom: number; quadrant: "Leading" | "Weakening" | "Lagging" | "Improving"; ret1m: number; names: number }
export function sectorRotation(px: Px[], smaN = 60, momN = 10): RotRow[] {
  const n = Math.min(...px.map((p) => p.adj.length)); if (n < smaN + momN + 5) return [];
  const idx = (set: Px[]) => { const out: number[] = [1]; for (let i = 1; i < n; i++) { const rs = set.map((p) => { const a = p.adj[p.adj.length - n + i], b = p.adj[p.adj.length - n + i - 1]; return a / b - 1; }).filter(Number.isFinite); out.push(out[i - 1] * (1 + (rs.length ? mean(rs) : 0))); } return out; };
  const mkt = idx(px); const secs = new Map<string, Px[]>(); for (const p of px) if (p.sector) (secs.get(p.sector) ?? secs.set(p.sector, []).get(p.sector)!).push(p);
  const res: RotRow[] = [];
  for (const [sector, set] of secs) {
    if (set.length < 3) continue;
    const s = idx(set); const rs = s.map((v, i) => v / mkt[i]);
    const ratio = (i: number) => 100 * rs[i] / mean(rs.slice(i - smaN + 1, i + 1));
    const r = ratio(n - 1), mom = 100 * r / ratio(n - 1 - momN);
    res.push({ sector, rsRatio: r, rsMom: mom, quadrant: r >= 100 ? (mom >= 100 ? "Leading" : "Weakening") : (mom >= 100 ? "Improving" : "Lagging"), ret1m: s[n - 1] / s[n - 22] - 1, names: set.length });
  }
  return res.sort((a, b) => b.rsRatio - a.rsRatio);
}
export interface SeasonRow { month: number; avg: number; pUp: number; n: number }
/** Statistik historis per bulan kalender dari harga penutup yang disesuaikan. Kebanyakan sampel kecil: n ditampilkan. */
export function seasonality(t: number[], adj: number[]): SeasonRow[] {
  const last = new Map<string, number>();
  t.forEach((ts, i) => { if (Number.isFinite(adj[i])) last.set(new Date(ts * 1000).toISOString().slice(0, 7), adj[i]); });
  const keys = [...last.keys()].sort(); const by: number[][] = Array.from({ length: 12 }, () => []);
  for (let i = 1; i < keys.length; i++) by[Number(keys[i].slice(5)) - 1].push(last.get(keys[i])! / last.get(keys[i - 1])! - 1);
  return by.map((r, m) => ({ month: m + 1, avg: mean(r), pUp: r.length ? r.filter((x) => x > 0).length / r.length : NaN, n: r.length }));
}
export interface BalanceDay { date: string; foreignNetVal: number; domesticNetVal: number }
/** Posisi bersih: asing = (beli - jual) lembar × harga penutup (perkiraan); domestik = kebalikannya karena tiap transaksi punya dua sisi. */
export function balancePosition(days: { date: string; rows: { close: number; fBuy: number; fSell: number }[] }[]): BalanceDay[] {
  return [...days].sort((a, b) => a.date.localeCompare(b.date)).map((d) => { const f = sum(d.rows.map((r) => (r.fBuy - r.fSell) * r.close)); return { date: d.date, foreignNetVal: f, domesticNetVal: -f }; });
}

// ---------- Data simulasi (HANYA untuk uji/demo, selalu berlabel) ----------
export function simulateBrokerFeed(stock: string, days: number, seed = 7): { rows: BrokerRow[]; closes: Close[]; label: string } {
  let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const brokers = ["AK", "BK", "ZP", "MG", "YP", "CC", "KZ", "NI"]; const rows: BrokerRow[] = []; const closes: Close[] = [];
  let p = 1000; const start = Date.UTC(2026, 0, 5);
  for (let i = 0; i < days; i++) {
    const d = new Date(start + i * 86400_000); if (d.getUTCDay() % 6 === 0) continue; const ds = d.toISOString().slice(0, 10);
    const accum = i > days * 0.2 && i < days * 0.7; p *= 1 + (accum ? 0.004 : -0.001) + (r() - 0.5) * 0.01; closes.push({ d: ds, c: p });
    brokers.forEach((b, k) => { const base = 2000 + r() * 3000; const bias = b === "AK" && accum ? 0.7 : 0.5; rows.push({ d: ds, s: stock, b, bl: base * bias * 2, bv: base * bias * 2 * LOT * p, sl: base * (1 - bias) * 2, sv: base * (1 - bias) * 2 * LOT * p * (1 + 0.001 * k) }); });
  }
  return { rows, closes, label: "DATA SIMULASI — bukan data pasar" };
}

// ---------- Broker Action, tabel harian, aliran pembeli ke penjual ----------
export type ActionLabel = "Big Dist" | "Dist" | "Neutral" | "Acc" | "Big Acc";
/** Skor -1..1 dari konsentrasi top 3 dan top 5 net buyer vs net seller pada satu hari atau rentang. */
export function brokerAction(rows: BrokerRow[], stock: string, start?: string, end?: string): { score: number; label: ActionLabel; top3Buy: string[]; top3Sell: string[] } {
  const m = new Map<string, number>(); for (const r of rows) if (r.s === stock && inRange(r.d, start, end)) m.set(r.b, (m.get(r.b) ?? 0) + r.bl - r.sl);
  const e = [...m]; const buy = e.filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]), sell = e.filter((x) => x[1] < 0).sort((a, b) => a[1] - b[1]);
  const c = (k: number) => { const B = sum(buy.slice(0, k).map((x) => x[1])), S = sum(sell.slice(0, k).map((x) => -x[1])); return B + S > 0 ? (B - S) / (B + S) : 0; };
  const score = (c(3) + c(5)) / 2;
  return { score, label: score > 0.6 ? "Big Acc" : score > 0.15 ? "Acc" : score < -0.6 ? "Big Dist" : score < -0.15 ? "Dist" : "Neutral", top3Buy: buy.slice(0, 3).map((x) => x[0]), top3Sell: sell.slice(0, 3).map((x) => x[0]) };
}
export interface DayTableRow { broker: string; val: number; lot: number; freq: number | null; avg: number | null; type?: "F" | "D" | "B" }
export function dayTables(rows: BrokerRow[], stock: string, date: string): { buy: DayTableRow[]; sell: DayTableRow[] } {
  const m = new Map<string, { bv: number; bl: number; bf: number | null; sv: number; sl: number; sf: number | null; t?: "F" | "D" | "B" }>();
  for (const r of rows) if (r.s === stock && r.d === date) { const a = m.get(r.b) ?? m.set(r.b, { bv: 0, bl: 0, bf: null, sv: 0, sl: 0, sf: null, t: r.t }).get(r.b)!; a.bv += r.bv; a.bl += r.bl; a.sv += r.sv; a.sl += r.sl; if (r.bf != null) a.bf = (a.bf ?? 0) + r.bf; if (r.sf != null) a.sf = (a.sf ?? 0) + r.sf; }
  const all = [...m];
  return { buy: all.filter(([, a]) => a.bl > 0).map(([broker, a]) => ({ broker, val: a.bv, lot: a.bl, freq: a.bf, avg: avgPrice(a.bv, a.bl), type: a.t })).sort((a, b) => b.val - a.val), sell: all.filter(([, a]) => a.sl > 0).map(([broker, a]) => ({ broker, val: a.sv, lot: a.sl, freq: a.sf, avg: avgPrice(a.sv, a.sl), type: a.t })).sort((a, b) => b.val - a.val) };
}
/** Perkiraan siapa membeli dari siapa: nilai beli tiap net buyer dibagi ke net seller sebanding porsi jual bersihnya. Ini ESTIMASI (IDX tidak menerbitkan pasangan pembeli-penjual), bukan data transaksi. */
export function flowMatrix(rows: BrokerRow[], stock: string, date: string, top = 6): { buyers: { b: string; v: number }[]; sellers: { b: string; v: number }[]; links: { from: string; to: string; v: number }[] } {
  const m = new Map<string, number>(); for (const r of rows) if (r.s === stock && r.d === date) m.set(r.b, (m.get(r.b) ?? 0) + r.bv - r.sv);
  const buyers = [...m].filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]), sellers = [...m].filter((x) => x[1] < 0).sort((a, b) => a[1] - b[1]);
  const totS = sum(sellers.map((x) => -x[1])); const links: { from: string; to: string; v: number }[] = [];
  if (totS > 0) for (const [bb, bv] of buyers.slice(0, top)) for (const [sb, sv] of sellers.slice(0, top)) links.push({ from: bb, to: sb, v: bv * (-sv / totS) });
  return { buyers: buyers.slice(0, top).map(([b, v]) => ({ b, v })), sellers: sellers.slice(0, top).map(([b, v]) => ({ b, v: -v })), links };
}
