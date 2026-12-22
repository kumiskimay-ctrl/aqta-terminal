"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Notice, Panel } from "@/components/ui";
import { big } from "@/components/quant/fmt";
import { Inventory } from "@/components/stocks/BrokerFlowView";
import { pc } from "@/components/quant/fmt";
import type { SignalRow } from "@/lib/stocks/flowSignals";
import type { EyeOut, EyeRow } from "@/lib/stocks/eagleEye";

type Resp = Omit<EyeOut, "rows"> & { at: number; partial: boolean; leadingSectors: string[]; error?: string };
const SRC: Record<string, string> = { Penilaian: "bg-tick/15 text-tick", Quant: "bg-up/15 text-up", Insider: "bg-warn/15 text-warn", "Pola dana": "bg-up/15 text-up", Asing: "bg-tick/15 text-tick", Sektor: "bg-raised text-fg-dim", Setup: "bg-up/15 text-up" };
const MS: Record<string, string> = { "edge terbukti": "text-up", "indikasi kuat": "text-up", "indikasi lemah": "text-warn" };

function Card({ r, onOpen }: { r: EyeRow; onOpen: (c: string) => void }) {
  const pos = r.label === "Konfluensi positif";
  return (
    <button onClick={() => onOpen(r.code)} className={`rounded-xl border bg-surface p-3 text-left transition hover:border-tick/50 ${pos ? "border-up/30" : "border-down/30"}`}>
      <div className="flex items-baseline justify-between"><span className="text-[16px] font-semibold">{r.code}</span><span className={`font-mono text-[12px] ${pos ? "text-up" : "text-down"}`}>{pos ? r.pos : r.neg} sumber sejalan · {r.score >= 0 ? "+" : ""}{r.score.toFixed(2)}</span></div>
      <div className="text-[11.5px] text-fg-faint">{(r.name ?? "").slice(0, 28)} · {r.sector ?? ""} · Rp{big(r.value)}/hari</div>
      <ul className="mt-2 space-y-1">{r.signals.filter((s) => s.dir !== 0).slice(0, 5).map((s) => <li key={s.text} className="flex items-start gap-1.5 text-[12px]"><span className={`mt-0.5 shrink-0 rounded px-1 text-[10px] ${SRC[s.src] ?? "bg-raised"}`}>{s.src}</span><span className={s.dir > 0 ? "text-fg-dim" : "text-down/90"}>{s.dir > 0 ? "" : "⚠ "}{s.text}</span></li>)}</ul>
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
  return (
    <Panel title={`Bandarmologi · ${code}`} meta="pola harga, volume, ukuran transaksi, arus asing">
      <div className="flex flex-wrap items-baseline gap-3 px-4 pt-3"><span className={`text-[20px] font-semibold ${c}`}>{x.label}</span>{x.bandar && <span className="chip text-up">jejak bandar</span>}{x.retail && <span className="chip text-warn">dominasi ritel</span>}<span className="font-mono text-[12.5px] text-fg-dim">20 hari {pc(x.ret20, 1)} · posisi 3 bln {pc(x.pos60, 0)} · asing 20 hari {x.foreignNet20 == null ? "–" : pc(x.foreignNet20, 1)}</span></div>
      <ul className="space-y-0.5 px-4 py-3 text-[12.5px] text-fg-dim">{x.reasons.map((t) => <li key={t}>• {t}</li>)}{x.reasons.length === 0 && <li>Tidak ada pola menonjol.</li>}</ul>
      <p className="border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">Deteksi pola, bukan identitas pelaku. Identitas broker (inventory dan broker summary) ada di panel di bawah dan tampil begitu feed per saham masuk.</p>
    </Panel>
  );
}

export function EagleView() {
  const router = useRouter();
  const [d, setD] = useState<Resp | null>(null); const [pick, setPick] = useState("BBCA"); const [typed, setTyped] = useState("BBCA");
  useEffect(() => { const k = new URLSearchParams(window.location.search).get("kode"); if (k && /^[A-Za-z]{4}$/.test(k)) { setPick(k.toUpperCase()); setTyped(k.toUpperCase()); } }, []);
  useEffect(() => { let alive = true; fetch("/api/stocks/eagle").then(async (r) => { if (r.status === 401) { window.location.href = "/login"; return; } const j = await r.json(); if (alive) setD(j); }).catch(() => alive && setD({ error: "Tidak bisa menghubungi server." } as Resp)); return () => { alive = false; }; }, []);
  if (!d) return <Notice>Eagle Eye sedang memindai semua saham...</Notice>; if (d.error) return <Notice error>{d.error}</Notice>;
  const open = (c: string) => { setPick(c); setTyped(c); document.getElementById("meja")?.scrollIntoView({ behavior: "smooth" }); };
  const kpi: [string, number, string][] = [["Dipindai", d.summary.scanned, "saham likuid (≥ Rp2 M/hari)"], ["Konfluensi positif", d.summary.positive, "≥3 sumber sejalan"], ["Konfluensi negatif", d.summary.negative, "hindari / waspada"], ["Campuran", d.summary.mixed, "sinyal bertentangan"]];
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-xl border border-line bg-surface p-4"><div className="text-[11.5px] text-fg-dim">Eagle Eye · gabungan semua alat</div><p className="text-[16px] font-semibold">{d.headline}</p>
        {d.partial && <p className="mt-1 text-[12px] text-warn">Riwayat harga masih disiapkan; sinyal pola dana, sektor, dan setup belum ikut dihitung. Muat ulang beberapa menit lagi.</p>}
        {d.leadingSectors.length > 0 && <p className="mt-1 text-[12.5px] text-fg-dim">Sektor terkuat saat ini: {d.leadingSectors.slice(0, 5).join(", ")}.</p>}</div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">{kpi.map(([k, v, s]) => <div key={k} className="rounded-xl border border-line bg-surface p-3"><div className="text-[11.5px] text-fg-dim">{k}</div><div className="font-mono text-[24px] font-semibold">{v}</div><div className="text-[11.5px] text-fg-faint">{s}</div></div>)}</div>
      <div id="meja" className="flex flex-col gap-3 rounded-xl border border-tick/30 p-3">
        <div className="flex flex-wrap items-center gap-2"><span className="text-[14px] font-semibold">Meja analisis saham</span><input className="input w-24" value={typed} placeholder="Kode" onChange={(e) => { const v = e.target.value.toUpperCase().slice(0, 4); setTyped(v); if (v.length === 4) setPick(v); }} /><button className="btn" onClick={() => router.push(`/stocks?tab=nilai&kode=${pick}`)}>Buka Penilaian lengkap</button><span className="text-[12px] text-fg-faint">Klik kartu mana pun di bawah untuk memilih saham.</span></div>
        <Bandar code={pick} />
        <Inventory fixed={pick} />
      </div>
      <Panel title="Konfluensi positif" meta="urut kekuatan x jumlah sumber sejalan">{d.positive.length ? <div className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-3">{d.positive.map((r) => <Card key={r.code} r={r} onOpen={open} />)}</div> : <Notice>Tidak ada saham yang memenuhi syarat (minimal 3 sumber sejalan dan tanpa sinyal berat yang bertentangan). Sistem tidak memaksa ide.</Notice>}</Panel>
      <Panel title="Konfluensi negatif" meta="sinyal melemah serentak">{d.negative.length ? <div className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-3">{d.negative.map((r) => <Card key={r.code} r={r} onOpen={open} />)}</div> : <Notice>Tidak ada saham dengan sinyal negatif serentak.</Notice>}</Panel>
      <Panel title="Meter edge: alat mana yang benar-benar terbukti" meta="bobot sinyal mengikuti bukti ini"><ul className="divide-y divide-line/60">{d.edgeMeter.map((m) => <li key={m.tool} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-2 text-[12.5px]"><span>{m.tool}</span><span className={`font-semibold ${MS[m.status] ?? "text-fg-dim"}`}>{m.status}</span><span className="w-full text-[11.5px] text-fg-faint">{m.note}</span></li>)}</ul></Panel>
      <Notice>Konfluensi adalah penyaring: ia memilih saham yang didukung banyak sumber independen, bukan memastikan harga naik. Alat yang belum terbukti diberi bobot kecil dan tetap ditampilkan agar Anda bisa menilai sendiri. Klik kartu untuk penilaian lengkap. Bukan nasihat investasi.</Notice>
    </div>
  );
}
