"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Notice, Panel } from "@/components/ui";
import { big } from "@/components/quant/fmt";
import type { ChainOut, Dot, FlowEvent, Wallet } from "@/lib/stocks/flowChain";

type W = Wallet & { name: string; sector: string | null; dots: Dot[] };
type Resp = Omit<ChainOut, "inflow" | "outflow"> & { inflow: W[]; outflow: W[]; sectors: { sector: string; net: number }[]; error?: string };
const KC: Record<FlowEvent["kind"], string> = { "ASING MASUK": "bg-up/15 text-up", "ASING KELUAR": "bg-down/15 text-down", PENYERAPAN: "bg-tick/15 text-tick", "TRANSAKSI BLOK": "bg-warn/15 text-warn" };
const KL: Record<FlowEvent["kind"], { label: string; hint: string }> = {
  "ASING MASUK": { label: "Asing beli", hint: "Investor asing membeli jauh lebih banyak dari menjual" },
  "ASING KELUAR": { label: "Asing jual", hint: "Investor asing menjual jauh lebih banyak dari membeli" },
  PENYERAPAN: { label: "Diserap", hint: "Volume besar tetapi harga hampir tidak bergerak" },
  "TRANSAKSI BLOK": { label: "Transaksi besar", hint: "Ukuran transaksi jauh di atas biasanya" },
};
const DC = { selaras: "border-up/60", berlawanan: "border-down/60", info: "border-line" };
const rp = (v: number) => `${v < 0 ? "-" : "+"}Rp${big(Math.abs(v))}`;

/** Garis akumulasi arus bersih per hari: naik = dana terus masuk, turun = dana terus keluar. Titik = posisi terakhir. */
function Spark({ w }: { w: W }) {
  const W_ = 120, H_ = 34, pad = 3;
  let acc = 0; const cum = w.daily.map((x) => (acc += x.v)); if (cum.length < 2) return null;
  const lo = Math.min(0, ...cum), hi = Math.max(0, ...cum), span = hi - lo || 1;
  const X = (i: number) => pad + (i / (cum.length - 1)) * (W_ - pad * 2), Y = (v: number) => pad + (1 - (v - lo) / span) * (H_ - pad * 2);
  const pts = cum.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`), z = Y(0);
  const end = cum[cum.length - 1], col = end >= 0 ? "var(--color-up, #22c55e)" : "var(--color-down, #ef4444)", id = `sp-${w.code}`;
  return (
    <svg viewBox={`0 0 ${W_} ${H_}`} className="h-9 w-32 shrink-0 overflow-visible" role="img" aria-label={`Akumulasi arus bersih ${w.code}`}>
      <title>{`Akumulasi arus bersih ${w.daily.length} hari: ${rp(end)}`}</title>
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={col} stopOpacity="0.30" /><stop offset="100%" stopColor={col} stopOpacity="0" /></linearGradient></defs>
      <line x1={pad} x2={W_ - pad} y1={z} y2={z} stroke="currentColor" strokeOpacity="0.18" strokeDasharray="2 3" />
      <polygon points={`${X(0)},${z} ${pts.join(" ")} ${X(cum.length - 1)},${z}`} fill={`url(#${id})`} />
      <polyline points={pts.join(" ")} fill="none" stroke={col} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={X(cum.length - 1)} cy={Y(end)} r="2.6" fill={col} />
    </svg>
  );
}
function Board({ rows, title, sub, go, up }: { rows: W[]; title: string; sub: string; go: (c: string) => void; up: boolean }) {
  const top = rows.slice(0, 10), mx = Math.max(...top.map((w) => Math.abs(w.net)), 1);
  return (
    <section className={`overflow-hidden rounded-2xl border bg-surface ${up ? "border-up/20" : "border-down/20"}`}>
      <header className="flex items-baseline justify-between px-4 py-3"><div><h3 className="text-[14px] font-semibold">{title}</h3><p className="text-[11.5px] text-fg-faint">{sub}. Garis = akumulasi arus bersih per hari (naik = terus masuk).</p></div><span className={`text-[18px] ${up ? "text-up" : "text-down"}`}>{up ? "▲" : "▼"}</span></header>
      {top.length === 0 ? <Notice>Tidak ada saham likuid dengan arus bersih searah.</Notice> : <ul>{top.map((w, i) => (
        <li key={w.code} className="cursor-pointer border-t border-line/50 px-4 py-2.5 transition hover:bg-raised/40" onClick={() => go(w.code)}>
          <div className="flex items-center gap-3">
            <span className="w-5 text-center font-mono text-[11px] text-fg-faint">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2"><span className="text-[14px] font-semibold">{w.code}</span><span className="truncate text-[11px] text-fg-faint">{w.sector ?? ""}</span></div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-raised"><div className={`h-full rounded-full ${up ? "bg-up" : "bg-down"}`} style={{ width: `${Math.max(4, (Math.abs(w.net) / mx) * 100)}%` }} /></div>
            </div>
            <Spark w={w} />
            <div className={`w-24 text-right font-mono text-[13px] font-medium ${up ? "text-up" : "text-down"}`}>{rp(w.net)}</div>
          </div>
          <div className="ml-8 mt-1 flex flex-wrap gap-x-3 text-[11.5px] text-fg-dim"><span>{w.inDays} hari masuk, {w.outDays} hari keluar</span>{Math.abs(w.streak) >= 3 && <span className={w.streak > 0 ? "text-up" : "text-down"}>{Math.abs(w.streak)} hari beruntun {w.streak > 0 ? "masuk" : "keluar"}</span>}</div>
          {w.dots.length > 0 && <ul className="ml-8 mt-1.5 space-y-1">{w.dots.map((d) => <li key={d.text} className={`border-l-2 pl-2 text-[12px] leading-snug ${DC[d.kind]}`}>{d.text} <span className="text-[10.5px] text-fg-faint">{d.source}{d.kind === "berlawanan" ? " · berlawanan arus" : ""}</span></li>)}</ul>}
        </li>))}</ul>}
    </section>
  );
}

export function AliranView() {
  const router = useRouter();
  const [d, setD] = useState<Resp | null>(null); const [f, setF] = useState<FlowEvent["kind"] | "">("");
  useEffect(() => { let alive = true; fetch("/api/stocks/aliran").then(async (r) => { if (r.status === 401) { window.location.href = "/login"; return; } const j = await r.json(); if (alive) setD(j); }).catch(() => alive && setD({ error: "Tidak bisa menghubungi server." } as Resp)); return () => { alive = false; }; }, []);
  if (!d) return <Notice>Membaca aliran dana...</Notice>; if (d.error) return <Notice error>{d.error}</Notice>;
  const go = (c: string) => router.push(`/stocks?tab=eagle&kode=${c}`);
  const cc = d.conclusion, st = cc.stance;
  const tone = st === "masuk" ? "text-up" : st === "keluar" ? "text-down" : "text-fg";
  const badge = st === "masuk" ? "bg-up/15 text-up" : st === "keluar" ? "bg-down/15 text-down" : "bg-raised text-fg-dim";
  const badgeText = st === "masuk" ? "Dana asing masuk" : st === "keluar" ? "Dana asing keluar" : st === "seimbang" ? "Seimbang" : "Data belum cukup";
  const mx = Math.max(...d.market.map((m) => Math.abs(m.net)), 1);
  const inDays = (d.market ?? []).filter((m) => m.net > 0).length;
  const cnt = (k: FlowEvent["kind"]) => (d.events ?? []).filter((e) => e.kind === k).length;
  const smx = Math.max(...(d.sectors ?? []).map((x) => Math.abs(x.net)), 1);
  const ev = (d.events ?? []).filter((e) => !f || e.kind === f);
  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-hidden rounded-2xl border border-line bg-gradient-to-br from-surface via-surface to-tick/10 p-5">
        <div className="flex flex-wrap items-center gap-2"><span className="text-[12px] font-medium text-tick">Aliran Dana</span><span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${badge}`}>{badgeText}</span></div>
        <p className={`mt-2 max-w-3xl text-[20px] font-semibold leading-snug ${tone}`}>{cc.headline}</p>
        {d.market.length > 0 && <div className="mt-4">
          <div className={`flex h-20 items-center ${d.market.length > 30 ? "gap-px" : "gap-1.5"}`}>{d.market.map((m) => <div key={m.d} title={`${m.d}: ${rp(m.net)}`} className="relative flex h-full flex-1 items-center"><div className="absolute inset-x-0 top-1/2 h-px bg-line/60" /><div className={`absolute inset-x-0 rounded-sm ${m.net >= 0 ? "bottom-1/2 bg-up" : "top-1/2 bg-down"}`} style={{ height: `${Math.max(3, (Math.abs(m.net) / mx) * 50)}%` }} /></div>)}</div>
          <div className="mt-1 flex justify-between text-[10.5px] text-fg-faint"><span>{d.market[0].d.slice(5)}</span><span>Bersih asing per hari, hijau di atas garis berarti masuk</span><span>{d.market[d.market.length - 1].d.slice(5)}</span></div>
        </div>}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{([["Hari arus masuk", `${inDays} dari ${d.market.length}`, "hari bursa terakhir"], ["Asing beli besar", String(cnt("ASING MASUK")), "lonjakan beli"], ["Asing jual besar", String(cnt("ASING KELUAR")), "lonjakan jual"], ["Penyerapan dan blok", `${cnt("PENYERAPAN")} · ${cnt("TRANSAKSI BLOK")}`, "volume besar, harga stabil · transaksi besar"]] as [string, string, string][]).map(([k, v, sub]) => <div key={k} className="rounded-xl bg-canvas/50 px-3 py-2"><div className="font-mono text-[20px] font-semibold leading-none">{v}</div><div className="mt-1 text-[12px]">{k}</div><div className="text-[11px] text-fg-faint">{sub}</div></div>)}</div>
        <details className="mt-3 text-[12px] text-fg-dim"><summary className="cursor-pointer text-fg-faint hover:text-fg">Detail perhitungan</summary><ul className="mt-1 space-y-0.5">{cc.detail.map((t) => <li key={t}>• {t}</li>)}</ul></details>
      </div>

      <div className="grid gap-4 lg:grid-cols-2"><Board rows={d.inflow} title="Dana masuk terbesar" sub={`${d.market.length} hari bursa terakhir, perkiraan`} go={go} up /><Board rows={d.outflow} title="Dana keluar terbesar" sub={`${d.market.length} hari bursa terakhir, perkiraan`} go={go} up={false} /></div>

      {(d.sectors ?? []).length > 0 && <section className="rounded-2xl border border-line bg-surface p-4"><h3 className="text-[14px] font-semibold">Sektor tempat dana mengalir</h3><p className="mb-3 text-[11.5px] text-fg-faint">Gabungan saham di papan atas</p>
        <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">{(d.sectors ?? []).map((x) => <li key={x.sector} className="flex items-center gap-3 text-[12.5px]"><span className="w-36 shrink-0 truncate">{x.sector}</span><div className="relative h-2 flex-1 rounded-full bg-raised"><div className="absolute inset-y-0 left-1/2 w-px bg-line" /><div className={`absolute inset-y-0 rounded-full ${x.net >= 0 ? "left-1/2 bg-up" : "right-1/2 bg-down"}`} style={{ width: `${(Math.abs(x.net) / smx) * 50}%` }} /></div><span className={`w-24 text-right font-mono text-[12px] ${x.net >= 0 ? "text-up" : "text-down"}`}>{rp(x.net)}</span></li>)}</ul></section>}

      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        <header className="px-4 pt-3"><h3 className="text-[14px] font-semibold">Feed aliran</h3><p className="text-[11.5px] text-fg-faint">Lonjakan terbaru. Klik baris untuk membuka saham.</p></header>
        <div className="flex flex-wrap gap-1.5 px-4 py-3"><button className={`chip cursor-pointer ${!f ? "!border-tick !text-tick" : ""}`} onClick={() => setF("")}>Semua {d.events.length}</button>{(Object.keys(KL) as FlowEvent["kind"][]).map((k) => <button key={k} title={KL[k].hint} className={`chip cursor-pointer ${f === k ? "!border-tick !text-tick" : ""}`} onClick={() => setF(k)}>{KL[k].label} {cnt(k)}</button>)}</div>
        {ev.length === 0 ? <Notice>Tidak ada event pada filter ini.</Notice> : <ul>{ev.slice(0, 40).map((e, i) => <li key={i} onClick={() => go(e.code)} className="grid cursor-pointer grid-cols-[3rem_6.5rem_3.5rem_6rem_1fr] items-center gap-2 border-t border-line/50 px-4 py-2 text-[12.5px] transition hover:bg-raised/40 max-sm:grid-cols-[3rem_1fr_auto]"><span className="font-mono text-[11.5px] text-fg-faint">{e.date.slice(5)}</span><span className={`w-fit rounded-md px-1.5 py-0.5 text-[10.5px] font-medium ${KC[e.kind]}`}>{KL[e.kind].label}</span><span className="font-semibold max-sm:text-right">{e.code}</span><span className={`font-mono ${e.value >= 0 ? "text-up" : "text-down"} max-sm:col-span-1`}>{rp(e.value)}</span><span className="text-fg-dim max-sm:col-span-3">{e.note}</span></li>)}</ul>}
      </section>
      <Notice>Dibaca dari ringkasan harian IDX yang nyata. Nilai asing adalah perkiraan (lot bersih x harga penutupan), bukan nilai transaksi resmi. Ini bukan identitas broker: data itu tidak terbit gratis per saham. Titik yang berlawanan dengan arus ditampilkan, bukan disembunyikan. Bukan nasihat investasi.</Notice>
    </div>
  );
}
