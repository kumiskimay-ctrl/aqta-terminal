"use client";

import { sampleSub } from "@/lib/btSample";
import { useMemo, useState } from "react";
import { DataTable, Kpi, MiniSpark, Panel, type Column } from "@/components/ui";
import { useLocal } from "@/lib/useLocal";
import { Field, SideToggle, fmt, money, num, toneOf } from "./shared";

export interface JournalEntry {
  id: number;
  at: number;
  coin: string;
  side: "LONG" | "SHORT";
  entry: number;
  exit: number;
  qty: number;
  feePct: number;
  pnl: number;
  note: string;
}

/** Jurnal trading: tersimpan di browser ini; bisa diekspor ke CSV. */
export function Journal() {
  const [rows, setRows] = useLocal<JournalEntry[]>("aqta:journal:v1", []);
  const [f, setF] = useState({ coin: "BTC", side: "LONG" as "LONG" | "SHORT", entry: "", exit: "", qty: "", fee: "0.05", note: "" });

  const add = () => {
    const e = num(f.entry);
    const x = num(f.exit);
    const q = num(f.qty);
    if (!e || !x || !q || !f.coin.trim()) return;
    const gross = (f.side === "LONG" ? x - e : e - x) * q;
    const pnl = gross - (e * q + x * q) * (num(f.fee) / 100);
    setRows((r) => [{ id: Date.now(), at: Date.now(), coin: f.coin.trim().toUpperCase().replace(/USDT$/, ""), side: f.side, entry: e, exit: x, qty: q, feePct: num(f.fee), pnl, note: f.note }, ...r]);
    setF({ ...f, entry: "", exit: "", qty: "", note: "" });
  };

  const stats = useMemo(() => {
    const wins = rows.filter((r) => r.pnl > 0);
    const gp = wins.reduce((s, r) => s + r.pnl, 0);
    const gl = rows.filter((r) => r.pnl <= 0).reduce((s, r) => s - r.pnl, 0);
    const chrono = [...rows].reverse();
    let c = 0;
    const curve = chrono.map((r) => (c += r.pnl));
    return { total: rows.reduce((s, r) => s + r.pnl, 0), winRate: rows.length ? (wins.length / rows.length) * 100 : 0, pf: gl > 0 ? gp / gl : null, curve };
  }, [rows]);

  const exportCsv = () => {
    const head = "waktu,koin,arah,entry,exit,qty,fee_pct,pnl,catatan";
    const body = rows.map((r) => [new Date(r.at).toISOString(), r.coin, r.side, r.entry, r.exit, r.qty, r.feePct, r.pnl.toFixed(4), `"${r.note.replace(/"/g, '""')}"`].join(","));
    const url = URL.createObjectURL(new Blob([[head, ...body].join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "jurnal-aquant.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const cols: Column<JournalEntry>[] = [
    { key: "at", label: "Waktu", value: (r) => r.at, render: (r) => <span className="text-fg-dim">{new Date(r.at).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" })}</span> },
    { key: "coin", label: "Koin", value: (r) => r.coin, render: (r) => <span className="font-semibold">{r.coin}</span> },
    { key: "side", label: "Arah", value: (r) => r.side, render: (r) => <span className={r.side === "LONG" ? "text-up" : "text-down"}>{r.side}</span> },
    { key: "entry", label: "Entry", align: "right", value: (r) => r.entry, render: (r) => <span className="font-mono">{fmt(r.entry, 6)}</span>, hideMobile: true },
    { key: "exit", label: "Exit", align: "right", value: (r) => r.exit, render: (r) => <span className="font-mono">{fmt(r.exit, 6)}</span>, hideMobile: true },
    { key: "pnl", label: "PnL", align: "right", value: (r) => r.pnl, render: (r) => <span className={`font-mono ${toneOf(r.pnl)}`}>{money(r.pnl)}</span> },
    { key: "note", label: "Catatan", value: (r) => r.note, render: (r) => <span className="text-[12px] text-fg-dim">{r.note}</span>, hideMobile: true },
    { key: "del", label: "", value: () => null, render: (r) => (
      <button type="button" className="text-fg-faint hover:text-down" onClick={(ev) => { ev.stopPropagation(); setRows((x) => x.filter((y) => y.id !== r.id)); }}>hapus</button>
    ) },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Jumlah trade" value={rows.length} />
        <Kpi label="Win rate" value={rows.length ? `${fmt(stats.winRate, 1)}%` : "–"} sub={sampleSub(rows.length)} />
        <Kpi label="Total PnL" value={money(stats.total)} accent={toneOf(stats.total)} sub={stats.pf != null ? `Profit factor ${fmt(stats.pf)}` : undefined} />
        <Kpi label="Kurva ekuitas" value={<MiniSpark values={stats.curve} width={140} height={34} />} />
      </div>
      <Panel title="Catat trade">
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 lg:grid-cols-8">
          <Field label="Koin" value={f.coin} onChange={(v) => setF({ ...f, coin: v })} />
          <div className="col-span-2 sm:col-span-1">
            <p className="mb-1 text-[11.5px] text-fg-dim">Arah</p>
            <SideToggle side={f.side} onChange={(s) => setF({ ...f, side: s })} />
          </div>
          <Field label="Entry" value={f.entry} onChange={(v) => setF({ ...f, entry: v })} />
          <Field label="Exit" value={f.exit} onChange={(v) => setF({ ...f, exit: v })} />
          <Field label="Jumlah koin" value={f.qty} onChange={(v) => setF({ ...f, qty: v })} />
          <Field label="Fee per sisi" value={f.fee} onChange={(v) => setF({ ...f, fee: v })} suffix="%" />
          <Field label="Catatan" value={f.note} onChange={(v) => setF({ ...f, note: v })} />
          <div className="flex items-end">
            <button type="button" className="btn btn-primary h-9 w-full" onClick={add}>Simpan</button>
          </div>
        </div>
      </Panel>
      <Panel title="Riwayat" meta={<button type="button" className="text-tick hover:underline" onClick={exportCsv} disabled={!rows.length}>ekspor CSV</button>}>
        <DataTable rows={rows} columns={cols} rowKey={(r) => String(r.id)} initialSort={{ key: "at", dir: -1 }} empty="Belum ada trade. Data tersimpan di browser ini (bukan di server)." />
      </Panel>
    </div>
  );
}
