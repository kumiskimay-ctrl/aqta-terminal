import { connectDots } from "@/lib/stocks/connectDots";
import { stockSignal, type FlowRow } from "@/lib/stocks/flowSignals";
import { loadLinked } from "@/server/stockLinks";
import { rGet } from "@/server/redis";
import { NextResponse, type NextRequest } from "next/server";
import { brokerAction, dayTables, flowMatrix, aggregateDone, balancePosition, brokerStalker, flowPhases, inventoryByBroker, sectorRotation, seasonality, simulateBrokerFeed, type BrokerRow, type Close } from "@/lib/stocks/brokerFlow";
import { unpackDay } from "@/lib/stocks/flowAuto";
import { brokerStockDates, doneDates, loadBrokerStock, loadDone } from "@/server/brokerStock";
import { fetchPx, readyPanel } from "@/server/factorData";
import { loadFlowDays } from "@/server/flowDaily";
import { FOREIGN_LABEL, foreignFeed } from "@/lib/stocks/foreignFeed";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ymd = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);
const clean = (s: string | null) => (s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
const DEMO = "DATA SIMULASI, bukan data pasar. Hanya untuk mencoba tampilan.";

async function closesOf(code: string): Promise<Close[]> {
  try { const p = await fetchPx(code, null); return p.t.map((t, i) => ({ d: ymd(t), c: p.c[i] })); } catch { return []; }
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams; const kind = q.get("kind") ?? "status"; const demo = q.get("demo") === "1";
  const start = q.get("start") ?? undefined, end = q.get("end") ?? undefined;
  if (kind === "status") { const [d, dn] = await Promise.all([brokerStockDates(), doneDates(clean(q.get("stock")) || "BBCA")]); return NextResponse.json({ brokerDays: d.length, from: d[0] ?? null, to: d[d.length - 1] ?? null, doneDates: dn }); }

  if (kind === "rotation" || kind === "season") {
    const r = await readyPanel(Date.now() + 40_000);
    if (r.status !== "ready") return NextResponse.json({ status: r.status === "error" ? "error" : "building", ...(r.status === "building" ? { progress: r.progress } : { error: r.error }) });
    if (kind === "rotation") return NextResponse.json({ status: "ready", rows: sectorRotation(r.px) });
    const code = clean(q.get("stock")); const sec = q.get("sector");
    if (code) { const p = r.px.find((x) => x.code === code); return p ? NextResponse.json({ status: "ready", scope: code, rows: seasonality(p.t, p.adj) }) : NextResponse.json({ status: "error", error: "Saham tidak ada di universe 150 emiten terbesar." }); }
    const set = r.px.filter((p) => !sec || p.sector === sec); const n = Math.min(...set.map((p) => p.adj.length));
    const idx: number[] = [1]; for (let i = 1; i < n; i++) { const rs = set.map((p) => p.adj[p.adj.length - n + i] / p.adj[p.adj.length - n + i - 1] - 1).filter(Number.isFinite); idx.push(idx[i - 1] * (1 + rs.reduce((a, b) => a + b, 0) / (rs.length || 1))); }
    return NextResponse.json({ status: "ready", scope: sec ?? "Semua saham", sectors: [...new Set(r.px.map((p) => p.sector).filter(Boolean))].sort(), rows: seasonality(set[0].t.slice(-n), idx) });
  }
  if (kind === "balance") { const days = (await loadFlowDays()).map(unpackDay); return NextResponse.json({ status: "ready", rows: balancePosition(days) }); }

  if (kind === "done") {
    const stock = clean(q.get("stock")); const dates = await doneDates(stock); const date = q.get("date") ?? dates[dates.length - 1];
    if (!date) return NextResponse.json({ status: "empty", message: "Belum ada data done detail (tick) untuk saham ini. Feed tick tidak tersedia gratis dari IDX; endpoint penerima sudah siap." });
    return NextResponse.json({ status: "ready", date, dates, agg: aggregateDone(await loadDone(stock, date), q.get("bucket") === "day" ? "day" : "hour") });
  }

  // jenis yang butuh broker summary per saham
  let rows: BrokerRow[]; let label: string | null = null; let simCloses: Close[] | null = null;
  if (demo) { const f = simulateBrokerFeed(clean(q.get("stock")) || "DEMO", 90); rows = f.rows; simCloses = f.closes; label = DEMO; }
  else {
    rows = await loadBrokerStock();
    if (!rows.length) { rows = foreignFeed((await loadFlowDays()).map(unpackDay)); if (rows.length) label = FOREIGN_LABEL; }
  }
  if (!rows.length) return NextResponse.json({ status: "empty", message: "Data arus asing harian belum terkumpul, jadi perkiraan Asing vs Domestik belum bisa dibuat. Data terisi otomatis setelah Ringkasan Saham IDX berhasil diambil (buka tab Arus asing sekali). Broker summary per saham tidak diterbitkan gratis oleh IDX." });
  if (kind === "table" || kind === "action") {
    const stock = clean(q.get("stock")) || rows[0].s; const dates = [...new Set(rows.filter((r) => r.s === stock).map((r) => r.d))].sort(); const date = q.get("date") && dates.includes(q.get("date")!) ? q.get("date")! : dates[dates.length - 1];
    return NextResponse.json({ status: "ready", label, stock, dates, date, action: brokerAction(rows, stock, date, date), ...dayTables(rows, stock, date), matrix: flowMatrix(rows, stock, date), actionRange: brokerAction(rows, stock, start, end) });
  }
  if (kind === "connect") {
    const stock = clean(q.get("stock")) || rows[0].s; const cl = simCloses ?? (await closesOf(stock));
    const inv = inventoryByBroker(rows, stock, cl, start, end); const act = brokerAction(rows, stock, start, end);
    const [lk, panel, qr] = await Promise.all([loadLinked(stock).catch(() => null), readyPanel(Date.now() + 25_000).catch(() => null), rGet("aqta:quant:result:v2").catch(() => null)]);
    let signal: { label: string; reasons: string[] } | null = null;
    if (panel && panel.status === "ready") { const p = panel.px.find((x) => x.code === stock); if (p) { const days = (await loadFlowDays()).map(unpackDay).sort((a, b) => a.date.localeCompare(b.date)); const fr: FlowRow[] = days.flatMap((d) => d.rows.filter((x) => x.code === stock).map((x) => ({ date: d.date, close: x.close, volume: x.volume, value: x.value, freq: x.freq, fBuy: x.fBuy, fSell: x.fSell }))); const sg = stockSignal(p, fr, null); if (sg) signal = { label: sg.label, reasons: sg.reasons }; } }
    let quant: { rank: number | null; verdict: string | null; asOf: number | null } | null = null;
    if (qr) { try { const j = JSON.parse(qr) as { picks: { code: string }[]; verdict: { label: string }; asOf: number }; const i = j.picks.findIndex((x) => x.code === stock); quant = { rank: i >= 0 ? i + 1 : null, verdict: j.verdict.label, asOf: j.asOf }; } catch { /* abaikan */ } }
    const dots = connectDots({ stock, inv, action: { label: act.label, score: act.score }, simulated: demo, owners: lk?.owners ? { date: lk.owners.date, holders: lk.owners.holders, foreignPct: lk.owners.foreignPct } : null, group: lk?.group ? { parents: lk.group.parents.map((p) => ({ code: (p as { code?: string }).code, name: (p as { name?: string }).name })), children: lk.group.listedChildren.map((p) => ({ code: (p as { code?: string }).code, name: (p as { name?: string }).name })) } : null, foreign: lk?.flow ? { net5: lk.flow.net5, net10: lk.flow.net10 } : null, signal, quant });
    return NextResponse.json({ status: "ready", label, stock, ...dots });
  }
  if (kind === "stalker") return NextResponse.json({ status: "ready", label, brokers: [...new Set(rows.map((r) => r.b))].sort(), ...brokerStalker(rows, clean(q.get("broker")) || rows[0].b, start, end) });
  if (kind === "inventory") { const stock = clean(q.get("stock")) || rows[0].s; const cl = simCloses ?? (await closesOf(stock)); return NextResponse.json({ status: "ready", label, stocks: [...new Set(rows.map((r) => r.s))].sort(), result: inventoryByBroker(rows, stock, cl, start, end) }); }
  if (kind === "phase") {
    const stocks = [...new Set(rows.map((r) => r.s))].slice(0, 60); const m = new Map<string, Close[]>();
    if (simCloses) m.set(stocks[0], simCloses); else await Promise.all(stocks.map(async (s) => m.set(s, await closesOf(s))));
    return NextResponse.json({ status: "ready", label, rows: flowPhases(rows, m, start, end) });
  }
  return NextResponse.json({ status: "error", error: "jenis tidak dikenal" }, { status: 400 });
}
