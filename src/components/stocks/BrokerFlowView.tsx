"use client";

import { useCallback, useEffect, useState } from "react";
import { LwChart, type SeriesSpec } from "@/components/LwChart";
import { Notice, Panel, Tabs } from "@/components/ui";
import type { Dot, DotsOut } from "@/lib/stocks/connectDots";
import { f2, pc, tone, big } from "@/components/quant/fmt";
import type { DayTableRow, ActionLabel, InventoryResult, StalkRow, PhaseRow, DoneAgg, RotRow, SeasonRow, BalanceDay } from "@/lib/stocks/brokerFlow";

type Sub = "inv" | "stalk" | "fase" | "done" | "rot" | "musim";
const SUBS: [Sub, string][] = [["inv", "Inventory & pengendali"], ["stalk", "Broker stalker"], ["fase", "Fase aliran dana"], ["done", "Transaksi HAKA/HAKI"], ["rot", "Rotasi sektor"], ["musim", "Musiman & asing vs domestik"]];
const MON = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const COL = ["#2fe08a", "#4cc9f0", "#f5c451", "#ff7aa8"];
const BROKER_BASE = { status: "empty" as const };

function useGet<T>(url: string | null) {
  const [d, setD] = useState<T | null>(null); const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!url) return; let alive = true; let timer: ReturnType<typeof setTimeout>; setD(null); setErr(null);
    const load = async () => { try { const r = await fetch(url); if (r.status === 401) { window.location.href = "/login"; return; } const j = (await r.json()) as T & { status?: string }; if (!alive) return; setD(j); if (j.status === "building") timer = setTimeout(load, 3000); } catch { if (alive) setErr("Tidak bisa menghubungi server."); } };
    load(); return () => { alive = false; clearTimeout(timer); };
  }, [url]);
  return { d, err };
}
type Empty = { status: "empty"; message: string };
const SimBanner = ({ label }: { label: string | null }) => (label ? <div className={`rounded-lg border px-3 py-2 text-[12.5px] ${label.startsWith("DATA SIMULASI") ? "border-warn/50 bg-warn/10 text-warn" : "border-tick/40 bg-tick/10 text-fg-dim"}`}>{label}</div> : null);
const rp = (v: number) => `Rp${big(v)}`;

function Gate({ demo, setDemo, children, d }: { demo: boolean; setDemo: (v: boolean) => void; children: React.ReactNode; d: { status?: string; message?: string } | null }) {
  return (
    <div className="flex flex-col gap-3">
      <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-fg-dim"><input type="checkbox" checked={demo} onChange={(e) => setDemo(e.target.checked)} /> Coba dengan data simulasi (berlabel, bukan data pasar)</label>
      {d?.status === "empty" ? <Notice>{(d as Empty).message}</Notice> : children}
    </div>
  );
}


const ACT_POS: Record<ActionLabel, number> = { "Big Dist": 4, Dist: 22, Neutral: 50, Acc: 78, "Big Acc": 96 };
const TCOL: Record<string, string> = { F: "text-down", D: "text-tick", B: "text-up" };
const TNAME: Record<string, string> = { F: "Asing", D: "Domestik", B: "BUMN" };

function Gauge({ label, score }: { label: ActionLabel; score: number }) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between"><span className="text-[12.5px] text-fg-dim">Broker Action</span><span className={`text-[13px] font-semibold ${score > 0.15 ? "text-up" : score < -0.15 ? "text-down" : "text-fg"}`}>{label} · {f2(score)}</span></div>
      <div className="relative h-2.5 rounded-full" style={{ background: "linear-gradient(90deg,#ff5d73,#3a3f3c 50%,#2fe08a)" }}><div className="absolute top-1/2 h-4 w-1.5 -translate-y-1/2 rounded bg-fg" style={{ left: `${ACT_POS[label]}%` }} /></div>
      <div className="mt-1 flex justify-between text-[11px] text-fg-faint"><span>Big Dist</span><span>Neutral</span><span>Big Acc</span></div>
    </div>
  );
}

type TableResp = { status: string; label: string | null; stock: string; dates: string[]; date: string; action: { label: ActionLabel; score: number }; buy: DayTableRow[]; sell: DayTableRow[]; matrix: { buyers: { b: string; v: number }[]; sellers: { b: string; v: number }[]; links: { from: string; to: string; v: number }[] } };
function Sankey({ m }: { m: TableResp["matrix"] }) {
  if (!m.links.length) return <Notice>Tidak ada pasangan net buyer dan net seller pada hari ini.</Notice>;
  const H = 260, tb = m.buyers.reduce((a, x) => a + x.v, 0) || 1, ts = m.sellers.reduce((a, x) => a + x.v, 0) || 1;
  const pos = (arr: { b: string; v: number }[], tot: number) => { let y = 8; const o = new Map<string, { y: number; h: number }>(); for (const a of arr) { const h = Math.max(6, (a.v / tot) * (H - 16 - arr.length * 4)); o.set(a.b, { y, h }); y += h + 4; } return o; };
  const L = pos(m.buyers, tb), R = pos(m.sellers, ts); const offL = new Map<string, number>(), offR = new Map<string, number>();
  return (
    <svg viewBox={`0 0 520 ${H}`} className="w-full">
      {m.links.filter((l) => l.v > 0).map((l, i) => { const a = L.get(l.from)!, b = R.get(l.to)!; const hl = Math.max(1, (l.v / (m.buyers.find((x) => x.b === l.from)!.v || 1)) * a.h), hr = Math.max(1, (l.v / (m.sellers.find((x) => x.b === l.to)!.v || 1)) * b.h);
        const y1 = a.y + (offL.get(l.from) ?? 0), y2 = b.y + (offR.get(l.to) ?? 0); offL.set(l.from, (offL.get(l.from) ?? 0) + hl); offR.set(l.to, (offR.get(l.to) ?? 0) + hr);
        return <path key={i} d={`M70 ${y1} C 260 ${y1}, 260 ${y2}, 450 ${y2} L450 ${y2 + hr} C 260 ${y2 + hr}, 260 ${y1 + hl}, 70 ${y1 + hl} Z`} fill="#4cc9f0" opacity=".28" />; })}
      {[...L].map(([k, v]) => <g key={k}><rect x="62" y={v.y} width="8" height={v.h} fill="#2fe08a" /><text x="56" y={v.y + v.h / 2 + 4} textAnchor="end" fontSize="11" fill="currentColor">{k}</text></g>)}
      {[...R].map(([k, v]) => <g key={k}><rect x="450" y={v.y} width="8" height={v.h} fill="#ff5d73" /><text x="464" y={v.y + v.h / 2 + 4} fontSize="11" fill="currentColor">{k}</text></g>)}
    </svg>
  );
}
function FlowTables({ stock, demo }: { stock: string; demo: boolean }) {
  const [date, setDate] = useState("");
  const { d } = useGet<TableResp>(`/api/stocks/brokerflow?kind=table&stock=${stock}${date ? `&date=${date}` : ""}${demo ? "&demo=1" : ""}`);
  if (!d || d.status !== "ready") return null;
  const T = ({ rows, side }: { rows: DayTableRow[]; side: "B" | "S" }) => (
    <table className="w-full text-[12.5px]"><thead className="text-fg-dim"><tr className="text-left"><th className="px-3 py-1.5 font-normal">{side === "B" ? "Buy" : "Sell"}</th><th className="text-right font-normal">Val</th><th className="text-right font-normal">Lot</th><th className="text-right font-normal">Freq</th><th className="pr-3 text-right font-normal">Avg</th></tr></thead>
      <tbody>{rows.slice(0, 10).map((r) => <tr key={r.broker} className="border-t border-line/60"><td className={`px-3 py-1 font-semibold ${r.type ? TCOL[r.type] : ""}`} title={r.type ? TNAME[r.type] : "jenis broker tidak ada di feed"}>{r.broker}</td><td className="text-right font-mono">{rp(r.val)}</td><td className="text-right font-mono">{big(r.lot)}</td><td className="text-right font-mono text-fg-dim">{r.freq == null ? "–" : r.freq.toLocaleString("id-ID")}</td><td className="pr-3 text-right font-mono">{r.avg == null ? "–" : f2(r.avg, 0)}</td></tr>)}</tbody></table>);
  return (
    <Panel title={`Broker harian · ${d.stock}`} meta={d.date}>
      <div className="flex items-center gap-2 border-b border-line/60 px-4 py-2"><select className="input" value={d.date} onChange={(e) => setDate(e.target.value)}>{[...d.dates].reverse().slice(0, 40).map((x) => <option key={x}>{x}</option>)}</select></div>
      <div className="p-4"><Gauge label={d.action.label} score={d.action.score} /></div>
      <div className="grid gap-2 border-t border-line/60 lg:grid-cols-2"><div className="overflow-x-auto"><T rows={d.buy} side="B" /></div><div className="overflow-x-auto"><T rows={d.sell} side="S" /></div></div>
      <div className="border-t border-line/60 p-3"><div className="px-1 pb-1 text-[12.5px] text-fg-dim">Perkiraan aliran pembeli ke penjual (alokasi proporsional)</div><Sankey m={d.matrix} /><p className="px-1 text-[11.5px] text-fg-faint">Estimasi: nilai beli tiap net buyer dibagi ke net seller sebanding porsi jual bersihnya. IDX tidak menerbitkan pasangan pembeli-penjual asli. Warna kode broker (jenis asing/domestik/BUMN) hanya muncul bila feed menyertakan kolom jenis.</p></div>
    </Panel>
  );
}

const DK: Record<Dot["kind"], string> = { selaras: "border-up/60", berlawanan: "border-down/60", info: "border-line" };
function Connected({ stock, demo }: { stock: string; demo: boolean }) {
  const { d } = useGet<{ status: string; label: string | null } & DotsOut>(`/api/stocks/brokerflow?kind=connect&stock=${stock}${demo ? "&demo=1" : ""}`);
  if (!d) return <Notice>Menyambungkan titik data...</Notice>; if (d.status !== "ready") return null;
  const cls = d.verdict === "searah positif" ? "text-up" : d.verdict === "searah negatif" ? "text-down" : "text-warn";
  return (
    <Panel title={`Jejak terhubung · ${stock}`} meta={`${d.align} selaras · ${d.against} berlawanan`}>
      <div className="px-4 pt-3 text-[13px]">Kesimpulan: <span className={`font-semibold ${cls}`}>{d.verdict}</span><span className="text-fg-dim"> · menyambungkan broker flow dengan kepemilikan KSEI, grup usaha, arus asing, pola harga-volume, dan skor Quant. Titik yang berlawanan ditampilkan, tidak disembunyikan.</span></div>
      <ul className="space-y-1.5 p-4">{d.dots.map((x, i) => <li key={i} className={`rounded-lg border-l-2 bg-canvas/40 px-3 py-1.5 text-[12.5px] ${DK[x.kind]}`}><span>{x.text}</span><span className="ml-2 text-[11px] text-fg-faint">{x.source}{x.asOf ? ` · ${x.asOf}` : ""}</span></li>)}</ul>
    </Panel>
  );
}

export function Inventory({ fixed }: { fixed?: string } = {}) {
  const [demo, setDemo] = useState(false); const [own, setStock] = useState("BBCA"); const stock = fixed ?? own; const [mode, setMode] = useState<"val" | "lot">("val");
  const { d, err } = useGet<{ status: string; label: string | null; stocks: string[]; result: InventoryResult; message?: string }>(`/api/stocks/brokerflow?kind=inventory&stock=${stock}${demo ? "&demo=1" : ""}`);
  const r = d?.result;
  const series: SeriesSpec[] = r ? [
    ...r.brokers.slice(0, 4).map((b, i): SeriesSpec => ({ kind: "line", color: COL[i], title: b.broker, data: (mode === "val" ? b.seriesVal : b.series).map((x) => ({ time: Date.parse(x.d) / 1000, value: x.cum })) })),
    { kind: "line", color: "#9aa7a1", title: "Harga", dashed: true, scale: "px", data: r.dates.map((x, i) => ({ time: Date.parse(x) / 1000, value: r.closes[i] })).filter((x) => Number.isFinite(x.value)) },
  ] : [];
  return (
    <Gate demo={demo} setDemo={setDemo} d={d}>
      {!fixed && <div className="flex items-center gap-2"><span className="text-[12.5px] text-fg-dim">Saham</span><input className="input w-24" value={stock} onChange={(e) => setStock(e.target.value.toUpperCase().slice(0, 4))} /></div>}
      {err && <Notice error>{err}</Notice>}{!d && !err && <Notice>Memuat...</Notice>}
      {d?.status === "ready" && r && (<>
        <SimBanner label={d.label} />
        <Notice>{r.controllers.length ? <>Broker pengendali: <b>{r.controllers.join(", ")}</b>. </> : "Belum ada broker yang memenuhi syarat pengendali. "}{r.note}</Notice>
        <Panel title={`Inventory bersih per broker · ${r.stock}`} meta="garis putus-putus = harga"><div className="flex gap-2 border-b border-line/60 px-4 py-2"><button className={`chip cursor-pointer ${mode === "val" ? "!border-tick !text-tick" : ""}`} onClick={() => setMode("val")}>Value</button><button className={`chip cursor-pointer ${mode === "lot" ? "!border-tick !text-tick" : ""}`} onClick={() => setMode("lot")}>Lot</button></div><div className="p-3"><LwChart series={series} className="h-[300px]" /></div>
          <div className="overflow-x-auto border-t border-line/60"><table className="w-full min-w-[640px] text-[12.5px]"><thead className="text-fg-dim"><tr className="text-left"><th className="px-4 py-1.5 font-normal">Broker</th><th className="text-right font-normal">Inventory (lot)</th><th className="text-right font-normal">Nilai bersih</th><th className="text-right font-normal">Rata2 beli</th><th className="text-right font-normal">Rata2 jual</th><th className="text-right font-normal">Korelasi harga</th><th className="pr-4 text-right font-normal">Status</th></tr></thead>
            <tbody>{r.brokers.slice(0, 12).map((b) => <tr key={b.broker} className="border-t border-line/60"><td className="px-4 py-1.5 font-semibold">{b.broker}</td><td className={`text-right font-mono ${tone(b.netLot)}`}>{b.netLot.toLocaleString("id-ID", { maximumFractionDigits: 0 })}</td><td className={`text-right font-mono ${tone(b.netVal)}`}>{rp(b.netVal)}</td><td className="text-right font-mono">{b.avgBuy == null ? "–" : f2(b.avgBuy, 0)}</td><td className="text-right font-mono">{b.avgSell == null ? "–" : f2(b.avgSell, 0)}</td><td className="text-right font-mono">{b.corrPrice == null ? "–" : f2(b.corrPrice)}</td><td className="pr-4 text-right">{b.controller ? <span className="chip text-up">pengendali</span> : b.last5NetLot < 0 && b.netLot > 0 ? <span className="chip text-warn">mulai melepas</span> : <span className="text-fg-faint">–</span>}</td></tr>)}</tbody></table></div>
        </Panel>
        <FlowTables stock={stock} demo={demo} />
        <Connected stock={stock} demo={demo} /></>)}
    </Gate>
  );
}

function Stalker() {
  const [demo, setDemo] = useState(false); const [broker, setBroker] = useState("AK");
  const { d, err } = useGet<{ status: string; label: string | null; brokers: string[]; buys: StalkRow[]; sells: StalkRow[]; totalNetVal: number }>(`/api/stocks/brokerflow?kind=stalker&broker=${broker}${demo ? "&demo=1" : ""}`);
  const T = ({ rows, title }: { rows: StalkRow[]; title: string }) => (
    <Panel title={title}><div className="overflow-x-auto"><table className="w-full min-w-[460px] text-[12.5px]"><thead className="text-fg-dim"><tr className="text-left"><th className="px-4 py-1.5 font-normal">Saham</th><th className="text-right font-normal">Lot bersih</th><th className="text-right font-normal">Nilai bersih</th><th className="text-right font-normal">Rata2 beli</th><th className="pr-4 text-right font-normal">Rata2 jual</th></tr></thead>
      <tbody>{rows.map((x) => <tr key={x.stock} className="border-t border-line/60"><td className="px-4 py-1.5 font-semibold">{x.stock}</td><td className={`text-right font-mono ${tone(x.netLot)}`}>{x.netLot.toLocaleString("id-ID")}</td><td className={`text-right font-mono ${tone(x.netVal)}`}>{rp(x.netVal)}</td><td className="text-right font-mono">{x.avgBuy == null ? "–" : f2(x.avgBuy, 0)}</td><td className="pr-4 text-right font-mono">{x.avgSell == null ? "–" : f2(x.avgSell, 0)}</td></tr>)}</tbody></table></div></Panel>);
  return (
    <Gate demo={demo} setDemo={setDemo} d={d}>
      <div className="flex items-center gap-2"><span className="text-[12.5px] text-fg-dim">Kode broker</span><input className="input w-24" value={broker} onChange={(e) => setBroker(e.target.value.toUpperCase().slice(0, 2))} /></div>
      {err && <Notice error>{err}</Notice>}{!d && !err && <Notice>Memuat...</Notice>}
      {d?.status === "ready" && (<><SimBanner label={d.label} /><div className="grid gap-3 lg:grid-cols-2"><T rows={d.buys} title="Top net buy" /><T rows={d.sells} title="Top net sell" /></div></>)}
    </Gate>
  );
}

function Phases() {
  const [demo, setDemo] = useState(false);
  const { d, err } = useGet<{ status: string; label: string | null; rows: PhaseRow[] }>(`/api/stocks/brokerflow?kind=phase${demo ? "&demo=1" : ""}`);
  const [f, setF] = useState<string>("Akumulasi Besar");
  const names = ["Akumulasi Besar", "Markup", "Distribusi", "Mark-down"];
  return (
    <Gate demo={demo} setDemo={setDemo} d={d}>
      {err && <Notice error>{err}</Notice>}{!d && !err && <Notice>Memuat...</Notice>}
      {d?.status === "ready" && (<><SimBanner label={d.label} />
        <Tabs tabs={names.map((n) => [n, `${n} (${(d.rows ?? []).filter((r) => r.phase === n).length})`] as [string, string])} value={f} onChange={setF} />
        <Panel title={f}><div className="overflow-x-auto"><table className="w-full min-w-[520px] text-[12.5px]"><thead className="text-fg-dim"><tr className="text-left"><th className="px-4 py-1.5 font-normal">Saham</th><th className="text-right font-normal">Konsentrasi top 3</th><th className="text-right font-normal">Top 5</th><th className="text-right font-normal">Harga</th><th className="pr-4 font-normal">Pembeli / penjual utama</th></tr></thead>
          <tbody>{(d.rows ?? []).filter((r) => r.phase === f).map((r) => <tr key={r.stock} className="border-t border-line/60"><td className="px-4 py-1.5 font-semibold">{r.stock}</td><td className={`text-right font-mono ${tone(r.conc3)}`}>{f2(r.conc3)}</td><td className={`text-right font-mono ${tone(r.conc5)}`}>{f2(r.conc5)}</td><td className={`text-right font-mono ${tone(r.ret)}`}>{pc(r.ret, 1)}</td><td className="pr-4 text-fg-dim">{r.top3Buy.join(", ")} / {r.top3Sell.join(", ")}</td></tr>)}</tbody></table></div>
          <p className="border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">Konsentrasi = (net beli top buyer − net jual top seller) / jumlahnya, rentang −1 sampai 1. Akumulasi/Markup bila positif; Distribusi/Mark-down bila negatif. Markup dan Mark-down bila harga sudah bergerak lebih dari 5%.</p></Panel></>)}
    </Gate>
  );
}

function Done() {
  const [stock, setStock] = useState("BBCA");
  const { d, err } = useGet<{ status: string; message?: string; date?: string; dates?: string[]; agg?: DoneAgg }>(`/api/stocks/brokerflow?kind=done&stock=${stock}`);
  const a = d?.agg;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2"><span className="text-[12.5px] text-fg-dim">Saham</span><input className="input w-24" value={stock} onChange={(e) => setStock(e.target.value.toUpperCase().slice(0, 4))} /></div>
      {err && <Notice error>{err}</Notice>}{!d && !err && <Notice>Memuat...</Notice>}
      {d?.status === "empty" && <Notice>{d.message}</Notice>}
      {d?.status === "ready" && a && (<>
        {a.inferred > 0 && <Notice>{a.inferred} transaksi tidak membawa label HAKA/HAKI; sisinya ditebak dari arah harga (tick rule).</Notice>}
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">{[["HAKA (beli agresif)", `${a.haka.lot.toLocaleString("id-ID")} lot`, rp(a.haka.val), "text-up"], ["HAKI (jual agresif)", `${a.haki.lot.toLocaleString("id-ID")} lot`, rp(a.haki.val), "text-down"], ["Rasio HAKA", pc(a.haka.lot / Math.max(1, a.haka.lot + a.haki.lot), 0), "dari total lot", ""], ["Batas lot besar", `${a.threshold.toLocaleString("id-ID")} lot`, "10x median", ""]].map(([k, v, s, c]) => <div key={k} className="rounded-2xl border border-line bg-surface px-3.5 py-3"><div className="text-[11.5px] text-fg-dim">{k}</div><div className={`font-mono text-[20px] font-semibold ${c}`}>{v}</div><div className="text-[11.5px] text-fg-faint">{s}</div></div>)}</div>
        <Panel title="HAKA vs HAKI per periode"><div className="p-3"><LwChart className="h-[220px]" series={[{ kind: "histogram", color: "#2fe08a", title: "HAKA", data: a.buckets.map((b) => ({ time: Date.parse(b.k.length > 10 ? b.k + ":00:00Z" : b.k) / 1000, value: b.haka })) }, { kind: "histogram", color: "#ff5d73", title: "HAKI", data: a.buckets.map((b) => ({ time: Date.parse(b.k.length > 10 ? b.k + ":00:00Z" : b.k) / 1000, value: -b.haki })) }]} /></div></Panel>
        <div className="grid gap-3 lg:grid-cols-2">
          <Panel title="Lot besar"><ul className="divide-y divide-line/60 text-[12.5px]">{a.bigLots.slice(0, 10).map((t, i) => <li key={i} className="flex justify-between px-4 py-1.5"><span className="font-mono">{t.t.slice(11, 19)} {t.price}</span><span>{t.buyer}→{t.seller}</span><span className="font-mono">{t.lot.toLocaleString("id-ID")} lot</span></li>)}</ul></Panel>
          <Panel title="Crossing mencurigakan"><ul className="divide-y divide-line/60 text-[12.5px]">{a.crossings.length === 0 ? <li className="px-4 py-2 text-fg-faint">Tidak ada.</li> : a.crossings.slice(0, 10).map((c, i) => <li key={i} className="px-4 py-1.5"><span className="font-mono">{c.trade.t.slice(11, 19)} {c.trade.price} · {c.trade.lot.toLocaleString("id-ID")} lot</span><div className="text-[11.5px] text-fg-dim">{c.reason}</div></li>)}</ul></Panel>
        </div></>)}
    </div>
  );
}

function Rotation() {
  const { d, err } = useGet<{ status: string; rows: RotRow[]; error?: string; progress?: { have: number; need: number } }>("/api/stocks/brokerflow?kind=rotation");
  if (err) return <Notice error>{err}</Notice>; if (!d) return <Notice>Memuat...</Notice>;
  if (d.status === "building") return <Notice>Menyiapkan data harga {d.progress?.have}/{d.progress?.need}...</Notice>; if (d.status === "error") return <Notice error>{d.error}</Notice>;
  const Q: Record<string, string> = { Leading: "text-up", Improving: "text-tick", Weakening: "text-warn", Lagging: "text-down" };
  const xs = d.rows.map((r) => r.rsRatio), ys = d.rows.map((r) => r.rsMom); const lo = (a: number[]) => Math.min(95, ...a) - 1, hi = (a: number[]) => Math.max(105, ...a) + 1;
  const X = (v: number) => 30 + ((v - lo(xs)) / (hi(xs) - lo(xs))) * 560, Y = (v: number) => 270 - ((v - lo(ys)) / (hi(ys) - lo(ys))) * 250;
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Rotasi sektor (relative strength vs pasar)" meta="sumbu X = kekuatan relatif, Y = momentum">
        <svg viewBox="0 0 620 290" className="w-full"><line x1={X(100)} x2={X(100)} y1="10" y2="275" stroke="currentColor" opacity=".2" /><line x1="30" x2="595" y1={Y(100)} y2={Y(100)} stroke="currentColor" opacity=".2" />
          {[["Improving", 40, 25], ["Leading", 500, 25], ["Lagging", 40, 270], ["Weakening", 480, 270]].map(([t, x, y]) => <text key={t as string} x={x as number} y={y as number} fontSize="11" fill="currentColor" opacity=".45">{t}</text>)}
          {d.rows.map((r) => <g key={r.sector}><circle cx={X(r.rsRatio)} cy={Y(r.rsMom)} r="5" className={Q[r.quadrant]} fill="currentColor" /><text x={X(r.rsRatio) + 7} y={Y(r.rsMom) + 4} fontSize="10" fill="currentColor" opacity=".8">{r.sector.slice(0, 18)}</text></g>)}</svg>
        <div className="overflow-x-auto border-t border-line/60"><table className="w-full min-w-[480px] text-[12.5px]"><tbody>{d.rows.map((r) => <tr key={r.sector} className="border-t border-line/60 first:border-0"><td className="px-4 py-1.5">{r.sector}</td><td className={`font-medium ${Q[r.quadrant]}`}>{r.quadrant}</td><td className="text-right font-mono">RS {f2(r.rsRatio, 1)}</td><td className="text-right font-mono">Mom {f2(r.rsMom, 1)}</td><td className={`pr-4 text-right font-mono ${tone(r.ret1m)}`}>1 bln {pc(r.ret1m, 1)}</td></tr>)}</tbody></table></div>
        <p className="border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">Leading = kuat dan menguat; Weakening = kuat tapi melemah; Lagging = lemah dan melemah; Improving = lemah tapi mulai membaik. Indeks sektor = rata-rata return sama rata dari saham 150 terbesar di sektor itu.</p>
      </Panel>
    </div>
  );
}

function Seasonal() {
  const [scope, setScope] = useState(""); const [stock, setStock] = useState("");
  const url = `/api/stocks/brokerflow?kind=season${stock.length === 4 ? `&stock=${stock}` : scope ? `&sector=${encodeURIComponent(scope)}` : ""}`;
  const s = useGet<{ status: string; scope: string; sectors?: string[]; rows: SeasonRow[]; error?: string }>(url);
  const b = useGet<{ rows: BalanceDay[] }>("/api/stocks/brokerflow?kind=balance");
  const bar = (v: number, m: number) => <div className="relative h-2 w-28 rounded-full bg-raised"><div className={`absolute top-0 h-full rounded-full ${v >= 0 ? "bg-up" : "bg-down"}`} style={{ left: v >= 0 ? "50%" : `${50 - Math.min(50, (Math.abs(v) / m) * 50)}%`, width: `${Math.min(50, (Math.abs(v) / m) * 50)}%` }} /></div>;
  const mx = Math.max(1, ...(b.d?.rows ?? []).map((r) => Math.abs(r.foreignNetVal)));
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Posisi bersih asing vs domestik" meta="nilai diperkirakan: lembar × harga penutup">
        {!b.d ? <Notice>Memuat...</Notice> : b.d.rows.length === 0 ? <Notice>Data arus asing belum tersedia.</Notice> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[480px] text-[12.5px]"><thead className="text-fg-dim"><tr className="text-left"><th className="px-4 py-1.5 font-normal">Tanggal</th><th className="text-right font-normal">Asing</th><th className="font-normal"> </th><th className="pr-4 text-right font-normal">Domestik</th></tr></thead>
            <tbody>{[...b.d.rows].reverse().slice(0, 15).map((r) => <tr key={r.date} className="border-t border-line/60"><td className="px-4 py-1.5 font-mono">{r.date}</td><td className={`text-right font-mono ${tone(r.foreignNetVal)}`}>{rp(r.foreignNetVal)}</td><td className="px-3">{bar(r.foreignNetVal, mx)}</td><td className={`pr-4 text-right font-mono ${tone(r.domesticNetVal)}`}>{rp(r.domesticNetVal)}</td></tr>)}</tbody></table></div>)}
        <p className="border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">Domestik adalah kebalikan asing karena tiap transaksi punya dua sisi. Ini gabungan seluruh domestik (ritel + institusi), tidak dipisah.</p>
      </Panel>
      <Panel title={`Musiman: ${s.d?.scope ?? "..."}`} meta="5 tahun terakhir, sampel kecil">
        <div className="flex flex-wrap items-center gap-2 border-b border-line/60 px-4 py-2 text-[12.5px]"><span className="text-fg-dim">Sektor</span>
          <select className="input" value={scope} onChange={(e) => { setScope(e.target.value); setStock(""); }}><option value="">Semua saham</option>{(s.d?.sectors ?? []).map((x) => <option key={x}>{x}</option>)}</select>
          <span className="text-fg-dim">atau saham</span><input className="input w-24" placeholder="BBCA" value={stock} onChange={(e) => setStock(e.target.value.toUpperCase().slice(0, 4))} /></div>
        {!s.d ? <Notice>Memuat...</Notice> : s.d.status === "error" ? <Notice error>{s.d.error}</Notice> : s.d.status !== "ready" ? <Notice>Menyiapkan data...</Notice> : (
          <div className="grid grid-cols-3 gap-2 p-3 sm:grid-cols-6 lg:grid-cols-12">{s.d.rows.map((r) => <div key={r.month} className="rounded-lg border border-line bg-canvas/40 p-2 text-center"><div className="text-[11px] text-fg-dim">{MON[r.month - 1]}</div><div className={`font-mono text-[13px] font-semibold ${tone(r.avg)}`}>{pc(r.avg, 1)}</div><div className="text-[11px] text-fg-dim">naik {pc(r.pUp, 0)}</div><div className="text-[10px] text-fg-faint">n={r.n}</div></div>)}</div>)}
        <p className="border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">Dengan hanya 4 sampai 5 tahun, tiap bulan baru punya 4 sampai 5 pengamatan. Pola musiman dari sampel sekecil ini mudah kebetulan; jangan dijadikan dasar tunggal.</p>
      </Panel>
    </div>
  );
}

export function BrokerFlowView() {
  const [sub, setSub] = useState<Sub>("inv");
  const [st, setSt] = useState<{ brokerDays: number; from: string | null; to: string | null } | null>(null);
  const load = useCallback(async () => { try { const r = await fetch("/api/stocks/brokerflow?kind=status"); if (r.ok) setSt(await r.json()); } catch { /* abaikan */ } }, []);
  useEffect(() => { void load(); }, [load]);
  void BROKER_BASE;
  return (
    <div className="flex flex-col gap-3">
      <Notice>{st && st.brokerDays > 0 ? `Broker summary per saham: ${st.brokerDays} hari (${st.from} s/d ${st.to}).` : "IDX tidak menerbitkan data per broker per saham secara gratis, jadi alat di bawah memakai perkiraan Asing vs Domestik per saham dari Ringkasan Saham IDX (data nyata, nilai ditaksir dari lembar × harga rata-rata). Transaksi HAKA/HAKI butuh data tick dan belum tersedia. Rotasi sektor, musiman, dan posisi asing vs domestik memakai data nyata."}</Notice>
      <Tabs tabs={SUBS} value={sub} onChange={setSub} />
      {sub === "inv" && <Inventory />}{sub === "stalk" && <Stalker />}{sub === "fase" && <Phases />}{sub === "done" && <Done />}{sub === "rot" && <Rotation />}{sub === "musim" && <Seasonal />}
    </div>
  );
}
