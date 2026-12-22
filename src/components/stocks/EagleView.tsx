"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Notice, Panel } from "@/components/ui";
import { big } from "@/components/quant/fmt";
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

export function EagleView() {
  const router = useRouter();
  const [d, setD] = useState<Resp | null>(null);
  useEffect(() => { let alive = true; fetch("/api/stocks/eagle").then(async (r) => { if (r.status === 401) { window.location.href = "/login"; return; } const j = await r.json(); if (alive) setD(j); }).catch(() => alive && setD({ error: "Tidak bisa menghubungi server." } as Resp)); return () => { alive = false; }; }, []);
  if (!d) return <Notice>Eagle Eye sedang memindai semua saham...</Notice>; if (d.error) return <Notice error>{d.error}</Notice>;
  const open = (c: string) => router.push(`/stocks?tab=nilai&kode=${c}`);
  const kpi: [string, number, string][] = [["Dipindai", d.summary.scanned, "saham likuid (≥ Rp2 M/hari)"], ["Konfluensi positif", d.summary.positive, "≥3 sumber sejalan"], ["Konfluensi negatif", d.summary.negative, "hindari / waspada"], ["Campuran", d.summary.mixed, "sinyal bertentangan"]];
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-xl border border-line bg-surface p-4"><div className="text-[11.5px] text-fg-dim">Eagle Eye · gabungan semua alat</div><p className="text-[16px] font-semibold">{d.headline}</p>
        {d.partial && <p className="mt-1 text-[12px] text-warn">Riwayat harga masih disiapkan; sinyal pola dana, sektor, dan setup belum ikut dihitung. Muat ulang beberapa menit lagi.</p>}
        {d.leadingSectors.length > 0 && <p className="mt-1 text-[12.5px] text-fg-dim">Sektor terkuat saat ini: {d.leadingSectors.slice(0, 5).join(", ")}.</p>}</div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">{kpi.map(([k, v, s]) => <div key={k} className="rounded-xl border border-line bg-surface p-3"><div className="text-[11.5px] text-fg-dim">{k}</div><div className="font-mono text-[24px] font-semibold">{v}</div><div className="text-[11.5px] text-fg-faint">{s}</div></div>)}</div>
      <Panel title="Konfluensi positif" meta="urut kekuatan x jumlah sumber sejalan">{d.positive.length ? <div className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-3">{d.positive.map((r) => <Card key={r.code} r={r} onOpen={open} />)}</div> : <Notice>Tidak ada saham yang memenuhi syarat (minimal 3 sumber sejalan dan tanpa sinyal berat yang bertentangan). Sistem tidak memaksa ide.</Notice>}</Panel>
      <Panel title="Konfluensi negatif" meta="sinyal melemah serentak">{d.negative.length ? <div className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-3">{d.negative.map((r) => <Card key={r.code} r={r} onOpen={open} />)}</div> : <Notice>Tidak ada saham dengan sinyal negatif serentak.</Notice>}</Panel>
      <Panel title="Meter edge: alat mana yang benar-benar terbukti" meta="bobot sinyal mengikuti bukti ini"><ul className="divide-y divide-line/60">{d.edgeMeter.map((m) => <li key={m.tool} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-2 text-[12.5px]"><span>{m.tool}</span><span className={`font-semibold ${MS[m.status] ?? "text-fg-dim"}`}>{m.status}</span><span className="w-full text-[11.5px] text-fg-faint">{m.note}</span></li>)}</ul></Panel>
      <Notice>Konfluensi adalah penyaring: ia memilih saham yang didukung banyak sumber independen, bukan memastikan harga naik. Alat yang belum terbukti diberi bobot kecil dan tetap ditampilkan agar Anda bisa menilai sendiri. Klik kartu untuk penilaian lengkap. Bukan nasihat investasi.</Notice>
    </div>
  );
}
