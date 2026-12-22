"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Notice, Panel } from "@/components/ui";
import { big } from "@/components/quant/fmt";
import type { ChainOut, Dot, FlowEvent, Wallet } from "@/lib/stocks/flowChain";

type W = Wallet & { name: string; sector: string | null; dots: Dot[] };
type Resp = Omit<ChainOut, "inflow" | "outflow"> & { inflow: W[]; outflow: W[]; sectors: { sector: string; net: number }[]; error?: string };
const KC: Record<FlowEvent["kind"], string> = { "ASING MASUK": "bg-up/15 text-up", "ASING KELUAR": "bg-down/15 text-down", PENYERAPAN: "bg-tick/15 text-tick", "TRANSAKSI BLOK": "bg-warn/15 text-warn" };
const DC = { selaras: "border-up/60", berlawanan: "border-down/60", info: "border-line" };
const rp = (v: number) => `${v < 0 ? "-" : "+"}Rp${big(Math.abs(v))}`;

function Spark({ w }: { w: W }) {
  const m = Math.max(...w.daily.map((x) => Math.abs(x.v)), 1);
  return <div className="flex h-6 items-center gap-px">{w.daily.map((x) => <div key={x.d} title={`${x.d}: ${rp(x.v)}`} className={`w-1.5 rounded-sm ${x.v >= 0 ? "bg-up" : "bg-down"}`} style={{ height: `${Math.max(8, (Math.abs(x.v) / m) * 100)}%` }} />)}</div>;
}
function Board({ rows, title, go, tone }: { rows: W[]; title: string; go: (c: string) => void; tone: string }) {
  return (
    <Panel title={title} meta="10 hari terakhir, perkiraan">
      {rows.length === 0 ? <Notice>Tidak ada saham likuid dengan arus bersih searah.</Notice> : <ul className="divide-y divide-line/60">{rows.slice(0, 10).map((w) => (
        <li key={w.code} className="cursor-pointer px-4 py-2 hover:bg-raised/40" onClick={() => go(w.code)}>
          <div className="flex items-center justify-between gap-3"><div><span className="font-semibold">{w.code}</span> <span className="text-[11.5px] text-fg-faint">{w.sector ?? ""}</span></div><Spark w={w} /><div className={`font-mono text-[13px] ${tone}`}>{rp(w.net)}</div></div>
          <div className="text-[11.5px] text-fg-dim">{w.inDays} hari masuk · {w.outDays} hari keluar{Math.abs(w.streak) >= 3 ? ` · ${Math.abs(w.streak)} hari beruntun ${w.streak > 0 ? "masuk" : "keluar"}` : ""}</div>
          {w.dots.length > 0 && <ul className="mt-1 space-y-0.5">{w.dots.map((d) => <li key={d.text} className={`border-l-2 pl-2 text-[12px] ${DC[d.kind]}`}>{d.text} <span className="text-[11px] text-fg-faint">{d.source}{d.kind === "berlawanan" ? " · berlawanan" : ""}</span></li>)}</ul>}
        </li>))}</ul>}
    </Panel>
  );
}

export function AliranView() {
  const router = useRouter();
  const [d, setD] = useState<Resp | null>(null); const [f, setF] = useState<FlowEvent["kind"] | "">("");
  useEffect(() => { let alive = true; fetch("/api/stocks/aliran").then(async (r) => { if (r.status === 401) { window.location.href = "/login"; return; } const j = await r.json(); if (alive) setD(j); }).catch(() => alive && setD({ error: "Tidak bisa menghubungi server." } as Resp)); return () => { alive = false; }; }, []);
  if (!d) return <Notice>Membaca aliran dana...</Notice>; if (d.error) return <Notice error>{d.error}</Notice>;
  const go = (c: string) => router.push(`/stocks?tab=eagle&kode=${c}`);
  const cc = d.conclusion, tone = cc.stance === "masuk" ? "text-up" : cc.stance === "keluar" ? "text-down" : "text-fg";
  const mx = Math.max(...d.market.map((m) => Math.abs(m.net)), 1);
  const ev = d.events.filter((e) => !f || e.kind === f);
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-xl border border-line bg-surface p-4"><div className="text-[11.5px] text-fg-dim">Aliran dana pasar · arus asing</div><p className={`text-[16px] font-semibold ${tone}`}>{cc.headline}</p>
        <div className="mt-3 flex h-16 items-end gap-1">{d.market.map((m) => <div key={m.d} title={`${m.d}: ${rp(m.net)}`} className="flex flex-1 flex-col justify-end"><div className={`rounded-sm ${m.net >= 0 ? "bg-up" : "bg-down"}`} style={{ height: `${Math.max(4, (Math.abs(m.net) / mx) * 100)}%` }} /></div>)}</div>
        <ul className="mt-2 space-y-0.5 text-[12px] text-fg-dim">{cc.detail.map((t) => <li key={t}>• {t}</li>)}</ul></div>
      <div className="grid gap-3 lg:grid-cols-2"><Board rows={d.inflow} title="Dana masuk terbesar" go={go} tone="text-up" /><Board rows={d.outflow} title="Dana keluar terbesar" go={go} tone="text-down" /></div>
      {d.sectors.length > 0 && <Panel title="Sektor tempat dana mengalir" meta="gabungan saham di papan atas"><div className="flex flex-wrap gap-2 p-3">{d.sectors.map((s) => <span key={s.sector} className={`chip ${s.net >= 0 ? "text-up" : "text-down"}`}>{s.sector} {rp(s.net)}</span>)}</div></Panel>}
      <Panel title="Feed aliran" meta="lonjakan terbaru, klik untuk membuka saham">
        <div className="flex flex-wrap gap-2 border-b border-line/60 px-4 py-2"><button className={`chip cursor-pointer ${!f ? "!border-tick !text-tick" : ""}`} onClick={() => setF("")}>Semua</button>{(Object.keys(KC) as FlowEvent["kind"][]).map((k) => <button key={k} className={`chip cursor-pointer ${f === k ? "!border-tick !text-tick" : ""}`} onClick={() => setF(k)}>{k}</button>)}</div>
        {ev.length === 0 ? <Notice>Tidak ada event pada filter ini.</Notice> : <ul className="divide-y divide-line/60">{ev.slice(0, 50).map((e, i) => <li key={i} onClick={() => go(e.code)} className="flex cursor-pointer flex-wrap items-center gap-2 px-4 py-1.5 text-[12.5px] hover:bg-raised/40"><span className="w-20 font-mono text-[11.5px] text-fg-faint">{e.date.slice(5)}</span><span className={`rounded px-1.5 text-[10.5px] ${KC[e.kind]}`}>{e.kind}</span><span className="font-semibold">{e.code}</span><span className={`font-mono ${e.value >= 0 ? "text-up" : "text-down"}`}>{rp(e.value)}</span><span className="text-fg-dim">{e.note}</span></li>)}</ul>}
      </Panel>
      <Notice>Dibaca dari ringkasan harian IDX yang nyata. Nilai asing adalah perkiraan (lot bersih x harga penutupan). Ini bukan identitas broker: data itu tidak terbit gratis per saham. Titik yang berlawanan dengan arus ditampilkan, bukan disembunyikan. Bukan nasihat investasi.</Notice>
    </div>
  );
}
