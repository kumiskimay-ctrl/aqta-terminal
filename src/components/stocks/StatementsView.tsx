"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { publicSource } from "@/lib/sourceLabel";
import { useState } from "react";
import { LwChart, type SeriesSpec } from "@/components/LwChart";
import { Kpi, Notice, Panel, useApi } from "@/components/ui";
import { qLabel, type LineId, type QRow } from "@/lib/stocks/quarterly";
import type { Statements } from "@/lib/stocks/statements";
import { CodePicker } from "./useDetail";
import { DISCLAIMER } from "./shared";

interface Dot { kind: "selaras" | "berlawanan" | "info"; text: string; source: string; tab: string }
type Resp = { status: "empty"; message: string } | { status: "ready"; code: string; name: string; sector: string | null; source: string; at: number; rows: QRow[]; st: Statements; dots: Dot[]; stance: string | null; error?: string };
const idr = (v: number | null | undefined) => { if (v == null || !Number.isFinite(v)) return "–"; const a = Math.abs(v), s = v < 0 ? "-" : ""; return a >= 1e12 ? `${s}${(a / 1e12).toFixed(2)} T` : a >= 1e9 ? `${s}${(a / 1e9).toFixed(1)} M` : a >= 1e6 ? `${s}${(a / 1e6).toFixed(0)} jt` : `${s}${a.toFixed(0)}`; };
const pc = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? "–" : `${(v * 100).toFixed(d)}%`);
const LV = { ok: ["bg-up/15 text-up", "Baik"], warn: ["bg-warn/15 text-warn", "Waspada"], bad: ["bg-down/15 text-down", "Buruk"], na: ["bg-raised text-fg-faint", "Tidak ada data"] } as const;
const SC = { Sehat: "border-up/40 bg-up/5", Cukup: "border-warn/40 bg-warn/5", Lemah: "border-down/40 bg-down/5", "Data kurang": "border-line bg-surface" } as const;
const DC = { selaras: "border-up/60", berlawanan: "border-down/60", info: "border-line" } as const;
const T = (d: string) => Date.parse(d) / 1000;
const pts = (dates: string[], a: (number | null | undefined)[]) => dates.map((d, i) => ({ time: T(d), value: a[i] as number })).filter((p) => Number.isFinite(p.value));
const GROUPS: [string, [LineId, string][]][] = [
  ["Laba rugi", [["rev", "Pendapatan"], ["gp", "Laba kotor"], ["op", "Laba usaha"], ["ebitda", "EBITDA"], ["ni", "Laba bersih"]]],
  ["Neraca", [["assets", "Total aset"], ["liab", "Total liabilitas"], ["equity", "Ekuitas"], ["cash", "Kas"], ["debt", "Total utang"]]],
  ["Arus kas", [["cfo", "Arus kas operasi"], ["capex", "Belanja modal"], ["fcf", "Arus kas bebas"]]],
];

function Chart({ title, note, series, pct }: { title: string; note: string; series: SeriesSpec[]; pct?: boolean }) {
  return <Panel title={title} meta={note}><div className="p-3"><LwChart series={series} percent={pct} className="h-[240px]" /></div></Panel>;
}

function Body({ r }: { r: Extract<Resp, { status: "ready" }> }) {
  const router = useRouter(); const [raw, setRaw] = useState(false);
  const s = r.st, d = s.series.dates, k = s.kpi;
  const ni = s.series.v.ni ?? [];
  const charts: [string, string, SeriesSpec[], boolean?][] = [
    ["Pendapatan dan laba bersih", "batang = laba bersih per kuartal, garis = jumlah 4 kuartal terakhir", [
      { kind: "histogram", color: "#2fe08a", title: "Laba bersih", data: pts(d, ni).map((p) => ({ ...p, color: p.value >= 0 ? "#2fe08a" : "#ff5d73" })) },
      { kind: "line", color: "#4cc9f0", title: "Laba 4 kuartal", scale: "ttm", data: pts(d, s.series.ttmNi) },
      { kind: "line", color: "#9aa7a1", title: "Pendapatan 4 kuartal", scale: "ttm", dashed: true, data: pts(d, s.series.ttmRev) }]],
    ["Margin", "seberapa besar laba dari tiap rupiah penjualan", [
      { kind: "line", color: "#f5c451", title: "Margin kotor", data: pts(d, s.series.gm) }, { kind: "line", color: "#4cc9f0", title: "Margin usaha", data: pts(d, s.series.om) }, { kind: "line", color: "#2fe08a", title: "Margin bersih", data: pts(d, s.series.nm) }], true],
    ["Uang tunai", "batang = arus kas operasi, garis = arus kas bebas", [
      { kind: "histogram", color: "#4cc9f0", title: "Arus kas operasi", data: pts(d, s.series.v.cfo ?? []).map((p) => ({ ...p, color: p.value >= 0 ? "#4cc9f0" : "#ff5d73" })) },
      { kind: "line", color: "#f5c451", title: "Arus kas bebas", scale: "fcf", data: pts(d, s.series.v.fcf ?? []) }]],
    ["Utang, kas, dan modal", "utang yang besar dibanding kas dan modal berarti risiko lebih tinggi", [
      { kind: "line", color: "#ff5d73", title: "Total utang", data: pts(d, s.series.v.debt ?? []) }, { kind: "line", color: "#2fe08a", title: "Kas", data: pts(d, s.series.v.cash ?? []) }, { kind: "line", color: "#4cc9f0", title: "Ekuitas", data: pts(d, s.series.v.equity ?? []) }]],
  ];
  return (
    <>
      <div className={`rounded-2xl border p-5 ${SC[s.stance]}`}>
        <div className="flex flex-wrap items-baseline gap-x-4"><span className="text-[22px] font-semibold">{r.code} · Laporan {s.stance.toLowerCase()}</span><span className="text-[13px] text-fg-dim">{r.name}{r.sector ? ` · ${r.sector}` : ""}</span>{s.score != null && <span className="ml-auto font-mono text-[22px]">{s.score}<span className="text-[13px] text-fg-dim">/100</span></span>}</div>
        <p className="mt-1 text-[13px]">{s.summary}</p>
        <p className="mt-1 text-[12px] text-fg-dim">Cakupan data {Math.round(s.coverage * 100)}%, {s.quarters} kuartal sampai {qLabel(s.latest)}.{s.coverage < 0.7 ? " Sebagian pemeriksaan tidak punya data, jadi kesimpulan kurang kuat." : ""}</p>
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-6">
        <Kpi label="Pendapatan 4 kuartal" value={idr(k.ttmRev)} sub="Rp" /><Kpi label="Laba bersih 4 kuartal" value={idr(k.ttmNi)} sub="Rp" /><Kpi label="Margin bersih" value={pc(k.nm)} sub="kuartal terbaru" />
        <Kpi label="ROE" value={pc(k.roe)} sub="imbal hasil modal" /><Kpi label="Utang / ekuitas" value={k.der == null ? "–" : `${k.der.toFixed(2)}x`} sub="makin kecil makin aman" /><Kpi label="Kas / laba" value={k.cfoNi == null ? "–" : `${k.cfoNi.toFixed(2)}x`} sub="≥0,8 sehat" />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">{charts.map(([t, n, sr, p]) => <Chart key={t} title={t} note={n} series={sr} pct={p} />)}</div>
      <Panel title="Pemeriksaan kualitas laporan" meta="tiap butir dijelaskan dengan bahasa sehari-hari"><ul className="divide-y divide-line/60">{s.checks.map((c) => (
        <li key={c.id} className="flex flex-wrap items-start gap-2 px-4 py-2 text-[12.5px]"><span className={`rounded px-1.5 text-[10.5px] ${LV[c.level][0]}`}>{LV[c.level][1]}</span><div className="min-w-0 flex-1"><div className="font-semibold">{c.name}</div><div className="text-fg-dim">{c.plain}</div><div className="text-[11.5px] text-fg-faint">{c.text}</div></div></li>))}</ul></Panel>
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Yang kuat"><ul className="space-y-1 p-4 text-[12.5px]">{s.strengths.length ? s.strengths.map((t) => <li key={t} className="text-up">• <span className="text-fg-dim">{t}</span></li>) : <li className="text-fg-faint">Belum ada aspek yang jelas kuat.</li>}</ul></Panel>
        <Panel title="Yang perlu diwaspadai"><ul className="space-y-1 p-4 text-[12.5px]">{s.risks.length ? s.risks.map((t) => <li key={t} className="text-warn">• <span className="text-fg-dim">{t}</span></li>) : <li className="text-fg-faint">Tidak ada aspek yang menonjol buruk.</li>}</ul></Panel>
      </div>
      <Panel title="Jejak terhubung" meta="laporan keuangan disambungkan dengan alat lain">
        {r.dots.length === 0 ? <Notice>Alat lain belum punya data untuk saham ini.</Notice> : <ul className="space-y-1.5 p-4">{r.dots.map((x, i) => <li key={i} className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border-l-2 bg-canvas/40 px-3 py-1.5 text-[12.5px] ${DC[x.kind]}`}><span>{x.text}<span className="ml-2 text-[11px] text-fg-faint">{x.source}{x.kind === "berlawanan" ? " · berlawanan dengan kondisi laporan" : x.kind === "selaras" ? " · searah" : ""}</span></span><button className="chip cursor-pointer" onClick={() => router.push(`/stocks?tab=${x.tab}&kode=${r.code}`)}>Buka</button></li>)}</ul>}
        <div className="flex flex-wrap gap-2 border-t border-line/60 px-4 py-2"><button className="chip cursor-pointer" onClick={() => router.push(`/stocks?tab=nilai&kode=${r.code}`)}>Penilaian lengkap</button><button className="chip cursor-pointer" onClick={() => router.push(`/stocks?tab=eagle&kode=${r.code}`)}>Eagle Eye</button><button className="chip cursor-pointer" onClick={() => router.push(`/stocks?tab=valuasi&kode=${r.code}`)}>Valuasi</button><button className="chip cursor-pointer" onClick={() => router.push(`/stocks?tab=narasi&kode=${r.code}`)}>Narasi vs realita</button></div>
      </Panel>
      <Panel title="Angka laporan" meta={publicSource(r.source)}>
        <div className="px-4 py-2"><button className="chip cursor-pointer" onClick={() => setRaw(!raw)}>{raw ? "Sembunyikan tabel" : "Tampilkan tabel angka"}</button></div>
        {raw && GROUPS.map(([g, lines]) => (
          <div key={g} className="overflow-x-auto border-t border-line/60"><table className="w-full min-w-[640px] text-[12.5px]"><thead className="text-fg-dim"><tr className="text-left"><th className="px-4 py-1.5 font-normal">{g}</th>{[...r.rows].slice(0, 8).map((c) => <th key={c.date} className="text-right font-normal">{qLabel(c.date)}</th>)}</tr></thead>
            <tbody>{lines.filter(([id]) => r.rows.some((c) => c.v[id] != null)).map(([id, nm]) => <tr key={id} className="border-t border-line/60"><td className="px-4 py-1.5 text-fg-dim">{nm}</td>{[...r.rows].slice(0, 8).map((c) => { const v = c.v[id]; return <td key={c.date} className={`text-right font-mono ${v != null && v < 0 ? "text-down" : ""}`}>{idr(v)}</td>; })}</tr>)}</tbody></table></div>))}
        <p className="border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">Angka dalam rupiah (jt = juta, M = miliar, T = triliun). Sumber gratis, tidak resmi, bisa tertunda atau tidak lengkap; cocokkan dengan laporan resmi emiten sebelum memutuskan. {DISCLAIMER}</p>
      </Panel>
    </>
  );
}

export function StatementsView() {
  const router = useRouter(); const code = (useSearchParams().get("kode") ?? "").toUpperCase();
  const api = useApi<Resp>(code.length === 4 ? `/api/stocks/lapkeu?kode=${code}` : null, 10 * 60_000);
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Laporan Keuangan" meta="otomatis: tren, kualitas, dan kesimpulan"><div className="space-y-2 p-4"><CodePicker value={code} onChange={(c) => router.replace(c ? `/stocks?tab=lapkeu&kode=${c}` : "/stocks?tab=lapkeu", { scroll: false })} /><p className="text-[11.5px] text-fg-faint">Pilih kode saham. Semua angka, rasio, dan kesimpulan dihitung otomatis; tidak ada yang perlu diisi.</p></div></Panel>
      {code.length !== 4 ? <Notice>Pilih kode saham untuk melihat laporannya.</Notice> : api.error ? <Notice error>{api.error}</Notice> : !api.data ? <Notice>Membaca laporan {code}...</Notice> : api.data.status === "empty" ? <Notice>{api.data.message}</Notice> : <Body r={api.data} />}
    </div>
  );
}
