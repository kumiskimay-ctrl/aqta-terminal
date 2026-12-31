"use client";

import { useMemo, useState } from "react";
import { Kpi, Notice, Panel, Pills, SkeletonRows, freshness, useApi } from "@/components/ui";
import { useLocal } from "@/lib/useLocal";
import type { SignalId, Style } from "@/lib/plan/engine";
import type { BoardRow } from "@/lib/plan/compact";
import type { BoardData } from "@/app/api/plan/board/route";
import { PlanBacktest } from "./PlanBacktest";
import { PlanCard } from "./PlanCard";
import { SignalChip, StyleTabs, priceFmt } from "./shared";
import { UnifiedChip, useUnifiedSignals } from "@/components/signal/Unified";
import { clashesWithUnified } from "@/lib/signal";

type Market = "stock" | "crypto";
type Filter = "all" | "buy" | "wait" | "avoid";
const FILTER: Record<Filter, (id: SignalId) => boolean> = {
  all: () => true,
  buy: (id) => id === "beli" || id === "beli-kecil",
  wait: (id) => id === "tunggu",
  avoid: (id) => id === "hindari" || id === "jual",
};
/** Angka kunci jangka panjang dalam satu baris pendek: fundamental untuk saham, ukuran dan jarak dari puncak untuk koin. */
function factsText(r: BoardRow, market: Market): string {
  const f = r.facts;
  if (!f) return "–";
  const sg = (v: number, d = 0) => `${v >= 0 ? "+" : ""}${v.toFixed(d)}%`;
  const parts = market === "stock"
    ? [f.rev != null && `Pend. ${sg(f.rev)}`, f.roe != null && `ROE ${f.roe.toFixed(0)}%`, f.per != null && `PER ${f.per.toFixed(1)}×`, f.dy != null && f.dy >= 2 && `Div ${f.dy.toFixed(1)}%`]
    : [f.rank != null && `#${f.rank}`, f.athChange != null && `${sg(f.athChange)} dari puncak`, f.ch1y != null && `1th ${sg(f.ch1y)}`];
  const t = parts.filter(Boolean).join(" · ");
  return t || "–";
}

/** Pandangan baris menurut gaya terpilih (data lama tanpa `by` jatuh ke milik swing). */
const view = (r: BoardRow, style: Style) => r.by?.[style] ?? { score: r.score, bias: r.bias, confidence: r.confidence, signal: r.signal };

/** Papan sinyal: saham atau koin diurutkan dari yang paling menjanjikan, klik untuk rencana lengkap. */
export function PlanBoard({ initialMarket = "stock", lockMarket = false, onOpenStock, onSelect }: { initialMarket?: Market; lockMarket?: boolean; onOpenStock?: (code: string) => void; onSelect?: (symbol: string) => void }) {
  const [market, setMarket] = useState<Market>(initialMarket);
  const [style, setStyle] = useLocal<Style>("aqta:plan:style", "swing");
  const [filter, setFilter] = useState<Filter>("buy");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const { data, error } = useApi<BoardData & { status?: string; progress?: unknown }>(`/api/plan/board?m=${market}`, 300_000);
  const building = data?.status === "building";
  const uni = useUnifiedSignals(market === "crypto" ? (data?.rows ?? []).map((r) => r.symbol) : []);
  const rows = useMemo(() => {
    const t = q.trim().toUpperCase();
    return (data?.rows ?? []).filter((r) => FILTER[filter](view(r, style).signal.id)).filter((r) => !t || r.symbol.includes(t) || (r.sector ?? "").toUpperCase().includes(t)).sort((x, y) => view(y, style).score - view(x, style).score);
  }, [data, filter, q, style]);
  const c = useMemo(() => (data?.rows ?? []).reduce<Record<string, number>>((acc, r) => { const id = view(r, style).signal.id; acc[id] = (acc[id] ?? 0) + 1; return acc; }, {}), [data, style]);
  const nBuy = (c.beli ?? 0) + (c["beli-kecil"] ?? 0), nAvoid = (c.hindari ?? 0) + (c.jual ?? 0);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        {!lockMarket && <Pills<Market> options={[["stock", "Saham IDX"], ["crypto", "Kripto"]]} value={market} onChange={(m) => { setMarket(m); setSel(null); setFilter("buy"); }} />}
        <StyleTabs value={style} onChange={setStyle} />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Peluang beli" value={data && !building ? nBuy : "–"} accent="text-up" sub="Beli atau beli kecil" />
        <Kpi label="Tunggu dulu" value={data && !building ? (c.tunggu ?? 0) : "–"} accent="text-warn" sub="Arah belum jelas" />
        <Kpi label="Hindari" value={data && !building ? nAvoid : "–"} accent="text-down" sub={market === "crypto" ? "Hindari beli atau jual" : "Tekanan turun"} />
        <Kpi label="Dicek" value={data && !building ? data.rows.length : "–"} sub={market === "stock" ? "Saham likuid" : "Koin besar"} />
      </div>
      {sel && !onSelect && <PlanCard market={market} symbol={sel} style={style} onStyle={setStyle} />}
      <Panel title="Papan sinyal" meta={building ? "menyiapkan data harga" : data ? freshness({ at: data.at, stale: false }, null) : error ? "gagal" : "memuat"}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line/70 px-3 py-2">
          <Pills<Filter> options={[["buy", "Peluang beli"], ["wait", "Tunggu"], ["avoid", "Hindari"], ["all", "Semua"]]} value={filter} onChange={setFilter} />
          <input className="input ml-auto h-8 w-full py-0 text-[12px] sm:w-56" value={q} onChange={(e) => setQ(e.target.value)} placeholder={market === "stock" ? "Cari kode atau sektor" : "Cari koin"} />
        </div>
        {!data && !error && <SkeletonRows rows={8} />}
        {error && !data && <Notice error>{error}</Notice>}
        {building && <Notice>Data harga sedang disiapkan untuk pertama kali. Muat ulang beberapa menit lagi.</Notice>}
        {data && !building && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[13px]">
              <thead className="text-[11.5px] text-fg-faint"><tr>{["", market === "stock" ? "Saham" : "Koin", ...(market === "crypto" ? ["Verdict terpadu"] : []), market === "crypto" ? "Sinyal grafik" : "Sinyal", "Outlook", ...(style === "panjang" ? ["Fundamental"] : []), "Harga", "Zona masuk", "Stop", "Target 1", "Untung:rugi"].map((h, i) => <th key={i} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line/60">
                {rows.map((r, i) => {
                  const l = r.plans[style], v = view(r, style);
                  return (
                    <tr key={r.symbol} onClick={() => (onSelect ? onSelect(r.symbol) : setSel(r.symbol))} className={`cursor-pointer hover:bg-raised/40 ${sel === r.symbol ? "bg-tick/10" : ""}`}>
                      <td className="px-3 py-2 font-mono text-[11px] text-fg-faint">{i + 1}</td>
                      <td className="px-3 py-2"><div className="flex items-center gap-1.5 font-semibold">{r.symbol}{r.warns > 0 && <span title={r.warnText ?? ""} className="rounded bg-warn/15 px-1 text-[10px] font-semibold text-warn">⚠ {r.warns}</span>}</div>{r.sector && <div className="max-w-[10rem] truncate text-[11px] text-fg-faint">{r.sector}</div>}</td>
                      {market === "crypto" && <td className="px-3 py-2"><UnifiedChip row={uni.map[r.symbol]} loading={uni.loading} failed={uni.failed.has(r.symbol)} /></td>}
                      <td className="px-3 py-2"><SignalChip id={v.signal.id} label={v.signal.label} />{market === "crypto" && clashesWithUnified(uni.map[r.symbol]?.final, v.signal.id) && <div className="mt-0.5 text-[10.5px] text-warn" title="Grafik harian saja belum menimbang statistik, whale, dan makro. Ikuti verdict terpadu.">beda dengan verdict</div>}</td>
                      <td className="px-3 py-2"><div className={`text-[12.5px] font-medium ${v.bias === "Naik" ? "text-up" : v.bias === "Turun" ? "text-down" : "text-warn"}`}>{v.bias === "Naik" ? "Bull" : v.bias === "Turun" ? "Bear" : "Sideways"} <span className="font-normal text-fg-faint">· {v.confidence.toLowerCase()}</span></div><div className="mt-1 h-1 w-24 rounded-full bg-raised"><div className={`h-1 rounded-full ${v.score >= 0 ? "bg-up" : "bg-down"}`} style={{ width: `${Math.min(100, Math.abs(v.score))}%` }} /></div></td>
                      {style === "panjang" && <td className="px-3 py-2 text-[11.5px] text-fg-dim">{factsText(r, market)}</td>}
                      <td className="px-3 py-2 font-mono">{priceFmt(r.price)}</td>
                      <td className="px-3 py-2 font-mono text-tick">{priceFmt(l.entryLo)} – {priceFmt(l.entryHi)}{!l.ready && <span className="ml-1 text-[10.5px] text-fg-faint">pantau</span>}</td>
                      <td className="px-3 py-2 font-mono text-down">{priceFmt(l.stop)}</td>
                      <td className="px-3 py-2 font-mono text-up">{priceFmt(l.t1)}</td>
                      <td className="px-3 py-2 font-mono">1 : {l.rr1.toFixed(1)}</td>
                    </tr>
                  );
                })}
                {rows.length === 0 && <tr><td colSpan={11} className="px-3 py-6 text-center text-fg-faint">Tidak ada yang cocok dengan filter ini.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {data && <p className="px-1 text-[11.5px] leading-snug text-fg-faint">{data.note} {market === "crypto" && " Verdict terpadu (teknikal + quant + keadaan sekitar) adalah acuan utama; Sinyal grafik hanya membaca grafik harian."} Klik baris untuk rencana lengkap{market === "stock" && onOpenStock && sel ? "" : ""}. Bukan saran investasi.</p>}
      {market === "stock" && onOpenStock && sel && <div><button className="btn" onClick={() => onOpenStock(sel)}>Buka semua analisis {sel}</button></div>}
      <PlanBacktest market={market} />
    </div>
  );
}
