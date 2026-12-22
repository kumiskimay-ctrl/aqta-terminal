"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Notice, Panel } from "@/components/ui";
import { pc } from "@/components/quant/fmt";
import type { SignalRow } from "@/lib/stocks/flowSignals";

type Resp = { status: "ready"; rows: SignalRow[]; flowDays: number; asOf: number } | { status: "building"; progress: { have: number; need: number } } | { status: "error"; error: string };
type Mode = "acc" | "dist" | "bandar" | "retail";
const MODES: [Mode, string, string][] = [
  ["acc", "Akumulasi", "Pola barang diserap pelan-pelan: volume hari naik dominan, atau volume besar tanpa harga bergerak."],
  ["dist", "Distribusi", "Pola barang dilepas: harga di dekat puncak tetapi volume tidak mendukung, atau volume jual dominan."],
  ["bandar", "Sinyal bandarmology", "Volume besar tanpa harga bergerak, dengan ukuran rata-rata transaksi besar (pola pelaku besar)."],
  ["retail", "Perilaku ritel", "Harga dan volume melonjak dengan transaksi kecil-kecil dan asing tidak ikut membeli (perkiraan ritel ramai)."],
];
const rpm = (x: number | null) => (x == null ? "–" : x >= 1e6 ? `Rp${(x / 1e6).toFixed(1)}jt` : `Rp${(x / 1e3).toFixed(0)}rb`);

export function SignalView() {
  const router = useRouter();
  const [r, setR] = useState<Resp | null>(null);
  const [mode, setMode] = useState<Mode>("acc");
  useEffect(() => {
    let alive = true; let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const res = await fetch("/api/stocks/signals");
        if (res.status === 401) { window.location.href = "/login"; return; }
        const b = (await res.json()) as Resp; if (!alive) return; setR(b);
        if (b.status === "building") timer = setTimeout(load, 3000);
      } catch { if (alive) setR({ status: "error", error: "Tidak bisa menghubungi server." }); }
    };
    load(); return () => { alive = false; clearTimeout(timer); };
  }, []);
  const list = useMemo(() => {
    if (!r || r.status !== "ready") return [];
    const f = (r.rows ?? []).filter((x) => (mode === "acc" ? x.label === "Akumulasi" : mode === "dist" ? x.label === "Distribusi" : mode === "bandar" ? x.bandar : x.retail));
    return f.sort((a, b) => (mode === "dist" ? b.distPts - a.distPts : b.accPts - a.accPts) || b.absorption - a.absorption);
  }, [r, mode]);
  if (!r) return <Panel title="Bandar & ritel"><Notice>Memuat...</Notice></Panel>;
  if (r.status === "error") return <Panel title="Bandar & ritel"><Notice error>{r.error}</Notice></Panel>;
  if (r.status === "building") return <Panel title="Bandar & ritel" meta="menyiapkan data otomatis"><Notice>Mengambil riwayat harga {r.progress.have}/{r.progress.need} saham. Halaman memperbarui diri.</Notice></Panel>;
  const cnt = (m: Mode) => (r.rows ?? []).filter((x) => (m === "acc" ? x.label === "Akumulasi" : m === "dist" ? x.label === "Distribusi" : m === "bandar" ? x.bandar : x.retail)).length;
  const cur = MODES.find((m) => m[0] === mode)!;
  return (
    <div className="flex flex-col gap-3">
      <Notice>Ini deteksi pola dari harga, volume, ukuran transaksi, dan arus asing. Bukan data identitas pelaku: IDX tidak menerbitkan broker per saham secara gratis. Perlakukan sebagai bahan telaah, bukan bukti ada bandar.</Notice>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {MODES.map(([id, name]) => (
          <button key={id} onClick={() => setMode(id)} aria-pressed={mode === id} className={`rounded-2xl border p-3 text-left transition ${mode === id ? "border-tick bg-tick/10" : "border-line bg-surface hover:border-tick/50"}`}>
            <div className="text-[12px] text-fg-dim">{name}</div><div className="font-mono text-[24px] font-semibold">{cnt(id)}</div><div className="text-[11.5px] text-fg-faint">dari {r.rows.length} saham</div>
          </button>))}
      </div>
      <Panel title={cur[1]} meta={`${list.length} saham · riwayat harga 5 th · ${r.flowDays} hari data IDX`}>
        <p className="border-b border-line/60 px-4 py-2 text-[12.5px] text-fg-dim">{cur[2]}</p>
        {list.length === 0 ? <Notice>Tidak ada saham yang memenuhi pola ini saat ini. Itu hasil normal; sistem tidak memaksa sinyal.</Notice> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-[12.5px]">
            <thead className="text-fg-dim"><tr className="text-left"><th className="px-4 py-1.5 font-normal">Saham</th><th className="font-normal">Mengapa terdeteksi</th><th className="text-right font-normal">20 hari</th><th className="text-right font-normal">Posisi 3 bln</th><th className="text-right font-normal">Asing 20h</th><th className="pr-4 text-right font-normal">Rata2 transaksi</th></tr></thead>
            <tbody>{list.slice(0, 60).map((x) => (
              <tr key={x.code} onClick={() => router.push(`/stocks?tab=dossier&kode=${x.code}`)} className="cursor-pointer border-t border-line/60 align-top hover:bg-raised/40">
                <td className="px-4 py-2"><div className="font-semibold">{x.code}</div><div className="text-[11px] text-fg-faint">{x.sector ?? ""}</div></td>
                <td className="py-2 pr-3 text-fg-dim"><ul className="space-y-0.5">{x.reasons.slice(0, 3).map((t) => <li key={t}>• {t}</li>)}</ul></td>
                <td className={`text-right font-mono ${x.ret20 >= 0 ? "text-up" : "text-down"}`}>{pc(x.ret20, 1)}</td>
                <td className="text-right font-mono">{pc(x.pos60, 0)}</td>
                <td className={`text-right font-mono ${x.foreignNet20 == null ? "text-fg-faint" : x.foreignNet20 >= 0 ? "text-up" : "text-down"}`}>{x.foreignNet20 == null ? "–" : pc(x.foreignNet20, 1)}</td>
                <td className="pr-4 text-right font-mono text-fg-dim">{rpm(x.avgTrade)}</td>
              </tr>))}</tbody>
          </table></div>)}
        <p className="border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">Posisi 3 bln: 0% = harga terendah, 100% = tertinggi dalam 60 hari. Klik baris untuk membuka dossier. Universe: 150 emiten terbesar.</p>
      </Panel>
    </div>
  );
}
