"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Notice, Panel } from "@/components/ui";
import { big } from "@/components/quant/fmt";
import { Inventory } from "@/components/stocks/BrokerFlowView";
import { pc } from "@/components/quant/fmt";
import type { SignalRow } from "@/lib/stocks/flowSignals";
import type { EyeOut, EyeRow } from "@/lib/stocks/eagleEye";

type Resp = Omit<EyeOut, "rows"> & { at: number; partial: boolean; leadingSectors: string[]; error?: string };
const SOURCES = ["Penilaian", "Quant", "Insider", "Pola dana", "Asing", "Sektor", "Setup"];
const SRC: Record<string, string> = { Penilaian: "bg-tick/15 text-tick", Quant: "bg-up/15 text-up", Insider: "bg-warn/15 text-warn", "Pola dana": "bg-up/15 text-up", Asing: "bg-tick/15 text-tick", Sektor: "bg-raised text-fg-dim", Setup: "bg-up/15 text-up" };
const MS: Record<string, string> = { "edge terbukti": "bg-up/15 text-up", "indikasi kuat": "bg-up/15 text-up", "indikasi lemah": "bg-warn/15 text-warn" };

function Strength({ r, pos }: { r: EyeRow; pos: boolean }) {
  const on = new Set((r.signals ?? []).filter((s) => (pos ? s.dir > 0 : s.dir < 0)).map((s) => s.src));
  const n = pos ? r.pos : r.neg;
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-0.5" aria-label={`${n} dari ${SOURCES.length} sumber sejalan`}>{SOURCES.map((k) => <span key={k} title={k} className={`h-2 w-4 rounded-sm ${on.has(k) ? (pos ? "bg-up" : "bg-down") : "bg-raised"}`} />)}</div>
      <span className={`text-[11px] font-medium ${pos ? "text-up" : "text-down"}`}>{n} dari {SOURCES.length} sumber {pos ? "mendukung" : "memperingatkan"}</span>
    </div>
  );
}

function Card({ r, onOpen }: { r: EyeRow; onOpen: (c: string) => void }) {
  const pos = r.score >= 0;
  return (
    <button onClick={() => onOpen(r.code)} className={`group flex flex-col gap-2.5 rounded-2xl border bg-surface p-3.5 text-left transition hover:-translate-y-0.5 hover:bg-raised/40 hover:shadow-lg ${pos ? "border-up/25 hover:border-up/60" : "border-down/25 hover:border-down/60"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><div className="text-[17px] font-semibold leading-tight">{r.code}</div><div className="truncate text-[11.5px] text-fg-faint">{(r.name ?? "").slice(0, 30)}</div></div>
        <Strength r={r} pos={pos} />
      </div>
      <div className="flex flex-wrap gap-1.5 text-[11px] text-fg-dim"><span className="chip">{r.sector ?? "Sektor ?"}</span><span className="chip">Rp{big(r.value)}/hari</span></div>
      <ul className="space-y-1.5">{(r.signals ?? []).filter((s) => s.dir !== 0).slice(0, 5).map((s) => <li key={s.text} className="flex items-start gap-2 text-[12.5px] leading-snug"><span className={`mt-px shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-medium ${SRC[s.src] ?? "bg-raised"}`}>{s.src}</span><span className={s.dir > 0 ? "text-fg-dim" : "text-down/90"}>{s.text}</span></li>)}</ul>
      <span className="mt-auto text-[11.5px] text-fg-faint transition group-hover:text-tick">Lihat bandarmologi dan inventory ↓</span>
    </button>
  );
}

function Bandar({ code }: { code: string }) {
  const [rows, setRows] = useState<SignalRow[] | null>(null); const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { let alive = true; let t: ReturnType<typeof setTimeout>; const load = async () => { try { const r = await fetch("/api/stocks/signals"); if (r.status === 401) { window.location.href = "/login"; return; } const j = await r.json(); if (!alive) return; if (j.status === "ready") setRows(j.rows); else if (j.status === "building") { setMsg("Menyiapkan riwayat harga..."); t = setTimeout(load, 3000); } else setMsg(j.error ?? "Gagal memuat."); } catch { if (alive) setMsg("Tidak bisa menghubungi server."); } }; load(); return () => { alive = false; clearTimeout(t); }; }, []);
  const x = rows?.find((r) => r.code === code);
  if (!rows) return <Notice>{msg ?? "Memuat bandarmologi..."}</Notice>;
  if (!x) return <Notice>{code} tidak ada di 150 emiten terbesar yang dipindai pola dananya.</Notice>;
  const c = x.label === "Akumulasi" ? "text-up" : x.label === "Distribusi" ? "text-down" : "text-fg-dim";
  const tone = x.label === "Akumulasi" ? "border-up/30 bg-up/[0.06]" : x.label === "Distribusi" ? "border-down/30 bg-down/[0.06]" : "border-line/40 bg-surface/60";
  const tile = (label: string, val: string, color = "", sub?: ReactNode) => (
    <div className="rounded-xl bg-canvas/50 px-3 py-2.5"><p className="text-[11.5px] text-fg-dim">{label}</p><p className={`mt-0.5 font-mono text-[17px] font-semibold tabular-nums ${color}`}>{val}</p>{sub}</div>
  );
  const sign = (v: number | null | undefined) => (v == null ? "" : v > 0 ? "text-up" : v < 0 ? "text-down" : "");
  return (
    <section aria-label={`Bandarmologi ${code}`} className={`rounded-2xl border p-4 ${tone}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h3 className="text-[15px] font-semibold">Bandarmologi {code}</h3>
        <span className="text-[11.5px] text-fg-faint">pola harga, volume, ukuran transaksi, arus asing</span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className={`text-[26px] font-bold leading-none tracking-tight ${c}`}>{x.label}</span>
        {x.bandar && <span className="chip text-up">jejak bandar</span>}
        {x.retail && <span className="chip text-warn">dominasi ritel</span>}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {tile("Harga 20 hari", pc(x.ret20, 1), sign(x.ret20))}
        {tile("Posisi 3 bulan", pc(x.pos60, 0), "", <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-tick" style={{ width: `${Math.max(0, Math.min(1, x.pos60 ?? 0)) * 100}%` }} /></div>)}
        {tile("Asing 20 hari", x.foreignNet20 == null ? "–" : pc(x.foreignNet20, 1), sign(x.foreignNet20))}
      </div>
      <ul className="mt-3 flex flex-col gap-1.5 text-[13px] text-fg-dim">{x.reasons.map((t) => <li key={t} className="flex gap-2"><span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-tick" />{t}</li>)}{x.reasons.length === 0 && <li className="text-fg-faint">Tidak ada pola menonjol.</li>}</ul>
      <p className="mt-3 border-t border-line/40 pt-3 text-[11.5px] leading-relaxed text-fg-faint">Deteksi pola, bukan identitas pelaku. Identitas broker (inventory dan broker summary) ada di panel di bawah dan tampil begitu feed per saham masuk.</p>
    </section>
  );
}

export function EagleView() {
  const router = useRouter();
  const [d, setD] = useState<Resp | null>(null); const [pick, setPick] = useState("BBCA"); const [typed, setTyped] = useState("BBCA");
  const [tab, setTab] = useState<"pos" | "neg">("pos"); const [q, setQ] = useState(""); const [all, setAll] = useState(false);
  useEffect(() => { const k = new URLSearchParams(window.location.search).get("kode"); if (k && /^[A-Za-z]{4}$/.test(k)) { setPick(k.toUpperCase()); setTyped(k.toUpperCase()); } }, []);
  useEffect(() => { let alive = true; fetch("/api/stocks/eagle").then(async (r) => { if (r.status === 401) { window.location.href = "/login"; return; } const j = await r.json(); if (alive) setD(j); }).catch(() => alive && setD({ error: "Tidak bisa menghubungi server." } as Resp)); return () => { alive = false; }; }, []);
  if (!d) return <Notice>Eagle Eye sedang memindai semua saham...</Notice>; if (d.error) return <Notice error>{d.error}</Notice>;
  const open = (c: string) => { setPick(c); setTyped(c); document.getElementById("meja")?.scrollIntoView({ behavior: "smooth" }); };
  const list = (tab === "pos" ? d.positive ?? [] : d.negative ?? []).filter((r) => !q || r.code.includes(q.toUpperCase()) || (r.name ?? "").toUpperCase().includes(q.toUpperCase()));
  const shown = all || q ? list : list.slice(0, 12);
  const tabs: ["pos" | "neg", string, number, string][] = [["pos", "Layak diperhatikan", d.summary.positive, "text-up"], ["neg", "Waspada", d.summary.negative, "text-down"]];
  return (
    <div className="flex flex-col gap-4">
      <div className="relative overflow-hidden rounded-2xl border border-line bg-gradient-to-br from-surface via-surface to-tick/10 p-5">
        <div className="text-[12px] font-medium text-tick">Eagle Eye</div>
        <p className="mt-1 max-w-3xl text-[19px] font-semibold leading-snug">{d.headline}</p>
        <p className="mt-2 max-w-3xl text-[13px] leading-relaxed text-fg-dim">Cara kerjanya: {SOURCES.length} alat (penilaian, quant, insider, pola dana, asing, sektor, setup) dicek untuk tiap saham. Saham baru ditandai bila minimal 3 alat yang berbeda sepakat, jadi bukan satu sinyal yang kebetulan.</p>
        {d.partial && <p className="mt-2 text-[12px] text-warn">Riwayat harga masih disiapkan; sinyal pola dana, sektor, dan setup belum ikut dihitung. Muat ulang beberapa menit lagi.</p>}
        {(d.leadingSectors ?? []).length > 0 && <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[12px] text-fg-dim">Sektor terkuat: {(d.leadingSectors ?? []).slice(0, 5).map((x) => <span key={x} className="chip text-up">{x}</span>)}</div>}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{([["Dipindai", d.summary.scanned, "saham likuid"], ["Layak diperhatikan", d.summary.positive, "tiga sumber atau lebih sejalan"], ["Waspada", d.summary.negative, "sinyal melemah serentak"], ["Campuran", d.summary.mixed, "sinyal saling bertentangan"]] as [string, number, string][]).map(([k, v, sub]) => <div key={k} className="rounded-xl bg-canvas/50 px-3 py-2"><div className="font-mono text-[22px] font-semibold leading-none">{v}</div><div className="mt-1 text-[12px] text-fg">{k}</div><div className="text-[11px] text-fg-faint">{sub}</div></div>)}</div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl bg-raised p-1">{tabs.map(([k, l, n, c]) => <button key={k} onClick={() => { setTab(k); setAll(false); }} className={`rounded-lg px-3.5 py-1.5 text-[13px] font-medium transition ${tab === k ? "bg-surface shadow " + c : "text-fg-dim hover:text-fg"}`}>{l} <span className="font-mono text-[12px] opacity-80">{n}</span></button>)}</div>
        <input className="input w-40" value={q} placeholder="Cari kode atau nama" onChange={(e) => setQ(e.target.value)} />
        <span className="text-[12px] text-fg-faint">Urut dari yang paling kuat. Klik kartu untuk analisis detail.</span>
      </div>

      {shown.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{shown.map((r) => <Card key={r.code} r={r} onOpen={open} />)}</div> : <Notice>{q ? "Tidak ada saham yang cocok dengan pencarian." : tab === "pos" ? "Belum ada saham yang memenuhi syarat (minimal 3 sumber sejalan dan tanpa sinyal berat yang bertentangan). Sistem tidak memaksa ide." : "Tidak ada saham dengan sinyal negatif serentak."}</Notice>}
      {!q && !all && list.length > 12 && <button className="btn self-center" onClick={() => setAll(true)}>Tampilkan semua {list.length} saham</button>}

      <div id="meja" className="flex flex-col gap-3 rounded-2xl border border-tick/30 bg-surface/40 p-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2"><span className="mr-1 text-[16px] font-semibold">Detail saham</span><input className="input w-24 text-center font-mono font-semibold" value={typed} placeholder="Kode" onChange={(e) => { const v = e.target.value.toUpperCase().slice(0, 4); setTyped(v); if (v.length === 4) setPick(v); }} /><button className="btn" onClick={() => router.push(`/stocks?tab=nilai&kode=${pick}`)}>Buka Penilaian lengkap</button><span className="basis-full text-[12px] text-fg-faint">Ketik kode atau klik kartu di atas.</span></div>
        <Bandar code={pick} />
        <Inventory fixed={pick} />
      </div>

      <Panel title="Seberapa terbukti tiap alat?" meta="makin terbukti, makin besar bobotnya di skor"><ul className="divide-y divide-line/60">{(d.edgeMeter ?? []).map((m) => <li key={m.tool} className="grid gap-1 px-4 py-2.5 text-[12.5px] sm:grid-cols-[10rem_9rem_1fr] sm:items-center"><span className="font-medium">{m.tool}</span><span className={`w-fit rounded-md px-2 py-0.5 text-[11.5px] font-medium ${MS[m.status] ?? "bg-raised text-fg-dim"}`}>{m.status}</span><span className="text-[11.5px] text-fg-faint">{m.note}</span></li>)}</ul></Panel>
      <Notice>Eagle Eye adalah penyaring: ia memilih saham yang didukung banyak sumber independen, bukan memastikan harga naik. Alat yang belum terbukti diberi bobot kecil tetapi tetap ditampilkan. Bukan nasihat investasi.</Notice>
    </div>
  );
}
