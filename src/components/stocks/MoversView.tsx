"use client";

import { useMemo, useState } from "react";
import { Panel } from "@/components/ui";
import { Gate, SourceBar, rp, sign, toneCls, useIdx } from "./shared";

const NUM = "h-9 rounded-lg border border-line-strong bg-canvas/60 px-2.5 font-mono text-[13px] outline-none focus:border-tick";

/** Top Gainer/Loser dan scanner pasar dari data screener IDX: filter sektor, nilai transaksi, harga, dan batas perubahan. */
export function MoversView() {
  const { data, error } = useIdx();
  const [sector, setSector] = useState("");
  const [minVal, setMinVal] = useState("1");
  const [minPrice, setMinPrice] = useState("50");
  const [sortBy, setSortBy] = useState<"ch" | "value" | "rvol" | "w1">("ch");
  const sectors = useMemo(() => [...new Set((data?.rows ?? []).map((r) => r.sector).filter((x): x is string => !!x))].sort(), [data]);
  const pool = useMemo(() => {
    const mv = (Number(minVal) || 0) * 1e9, mp = Number(minPrice) || 0;
    return (data?.rows ?? []).filter((r) => r.ch != null && (r.value ?? 0) >= mv && (r.price ?? 0) >= mp && (!sector || r.sector === sector));
  }, [data, sector, minVal, minPrice]);
  const gainers = useMemo(() => [...pool].filter((r) => (r.ch ?? 0) > 0).sort((a, b) => (b.ch ?? 0) - (a.ch ?? 0)).slice(0, 15), [pool]);
  const losers = useMemo(() => [...pool].filter((r) => (r.ch ?? 0) < 0).sort((a, b) => (a.ch ?? 0) - (b.ch ?? 0)).slice(0, 15), [pool]);
  const scan = useMemo(() => [...pool].sort((a, b) => (sortBy === "ch" ? Math.abs(b.ch ?? 0) - Math.abs(a.ch ?? 0) : (b[sortBy] ?? -Infinity) - (a[sortBy] ?? -Infinity))).slice(0, 30), [pool, sortBy]);
  const table = (rows: typeof pool) => (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px] text-left text-[13px]">
        <thead className="text-fg-faint"><tr>{["Kode", "Harga", "Hari ini", "1 mgg", "Nilai", "Vol rel."].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-line/70">
          {rows.map((r) => (
            <tr key={r.code}><td className="px-3 py-2"><b>{r.code}</b><span className="ml-2 hidden text-fg-faint sm:inline">{r.sector ?? ""}</span></td><td className="px-3 py-2 font-mono">{r.price?.toLocaleString("id-ID") ?? "–"}</td><td className={`px-3 py-2 font-mono ${toneCls(r.ch)}`}>{sign(r.ch, 2)}</td><td className={`px-3 py-2 font-mono ${toneCls(r.w1)}`}>{sign(r.w1, 1)}</td><td className="px-3 py-2 font-mono text-fg-dim">{rp(r.value)}</td><td className="px-3 py-2 font-mono text-fg-dim">{r.rvol != null ? `${r.rvol.toFixed(1)}×` : "–"}</td></tr>
          ))}
          {!rows.length && <tr><td colSpan={6} className="px-3 py-4 text-fg-dim">Tidak ada saham yang memenuhi filter.</td></tr>}
        </tbody>
      </table>
    </div>
  );
  return (
    <Gate data={data} error={error}>
      <div className="flex flex-col gap-3">
        <SourceBar data={data} error={error} />
        <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-panel/40 p-3">
          <label className="text-[11.5px] text-fg-dim">Sektor<select value={sector} onChange={(e) => setSector(e.target.value)} className={`${NUM} mt-1 block`}><option value="">Semua</option>{sectors.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label className="text-[11.5px] text-fg-dim">Min. nilai transaksi (Rp miliar)<input type="number" value={minVal} onChange={(e) => setMinVal(e.target.value)} className={`${NUM} mt-1 block w-28`} /></label>
          <label className="text-[11.5px] text-fg-dim">Min. harga (Rp)<input type="number" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} className={`${NUM} mt-1 block w-24`} /></label>
          <p className="text-[12px] text-fg-faint">Filter nilai dan harga menyingkirkan saham tidur yang melonjak karena transaksi kecil.</p>
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          <Panel title="Top Gainer" meta={`${gainers.length} saham`}>{table(gainers)}</Panel>
          <Panel title="Top Loser" meta={`${losers.length} saham`}>{table(losers)}</Panel>
        </div>
        <Panel title="Market Scanner" meta={`${pool.length} lolos filter`}>
          <div className="flex gap-2 px-3 pt-3 text-[12.5px]">
            {([["ch", "Gerak terbesar"], ["value", "Nilai transaksi"], ["rvol", "Volume relatif"], ["w1", "Naik 1 minggu"]] as const).map(([k, l]) => (
              <button key={k} onClick={() => setSortBy(k)} className={`rounded-lg border px-3 py-1.5 ${sortBy === k ? "border-tick text-tick" : "border-line-strong text-fg-dim"}`}>{l}</button>
            ))}
          </div>
          {table(scan)}
        </Panel>
      </div>
    </Gate>
  );
}
