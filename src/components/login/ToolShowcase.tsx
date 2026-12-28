"use client";

import { useState } from "react";

/** Pratinjau tampilan alat (kerangka antarmuka). Sengaja tanpa angka atau harga: hanya bentuk tata letak, bukan data pasar. */

const bar = (w: string, c = "bg-line") => <span className={`block h-1.5 rounded-full ${c}`} style={{ width: w }} />;

function Verdict() {
  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center gap-2"><span className="h-5 w-16 rounded-full bg-tick/25 ring-1 ring-tick/40" />{bar("38%", "bg-line-strong")}</div>
      <div className="flex gap-1"><span className="h-2 flex-[3] rounded-full bg-up/70" /><span className="h-2 flex-[2] rounded-full bg-warn/60" /><span className="h-2 flex-1 rounded-full bg-down/60" /></div>
      <div className="mt-1 flex flex-col gap-1.5">{bar("92%")}{bar("78%")}{bar("60%")}</div>
      <div className="mt-auto grid grid-cols-3 gap-1.5"><span className="h-7 rounded-md bg-raised" /><span className="h-7 rounded-md bg-raised" /><span className="h-7 rounded-md bg-raised" /></div>
    </div>
  );
}
function Levels() {
  const rows: [string, string][] = [["bg-up", "w-[70%]"], ["bg-up/60", "w-[55%]"], ["bg-tick", "w-[40%]"], ["bg-down/60", "w-[55%]"], ["bg-down", "w-[70%]"]];
  return (
    <div className="flex h-full flex-col justify-between gap-1.5">
      {rows.map(([c, w], i) => <div key={i} className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${c}`} /><span className={`h-px flex-1 border-t border-dashed border-line-strong`} /><span className={`h-2 rounded-full bg-raised ${w}`} /></div>)}
    </div>
  );
}
function Heat() {
  const cls = ["bg-tick/70", "bg-tick/35", "bg-down/60", "bg-tick/50", "bg-down/30", "bg-tick/20", "bg-down/70", "bg-tick/60"];
  return <div className="grid h-full grid-cols-6 grid-rows-4 gap-1">{Array.from({ length: 24 }).map((_, i) => <span key={i} className={`rounded-[3px] ${cls[(i * 5 + (i >> 2)) % cls.length]}`} />)}</div>;
}
function Feed() {
  return (
    <div className="flex h-full flex-col justify-between">
      {[0, 1, 2, 3, 4].map((i) => <div key={i} className="flex items-center gap-2"><span className={`h-3 w-3 rounded-full ${i % 2 ? "bg-down/70" : "bg-up/70"}`} />{bar(`${60 - i * 7}%`)}<span className="ml-auto h-4 w-10 rounded-full bg-raised" /></div>)}
    </div>
  );
}
function Chart() {
  return (
    <svg viewBox="0 0 200 100" className="h-full w-full" preserveAspectRatio="none" aria-hidden>
      <defs><linearGradient id="sc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--color-tick)" stopOpacity=".35" /><stop offset="1" stopColor="var(--color-tick)" stopOpacity="0" /></linearGradient></defs>
      {[25, 50, 75].map((y) => <path key={y} d={`M0 ${y}H200`} stroke="var(--color-line)" strokeWidth="1" />)}
      <path d="M0 70 L25 62 L50 66 L75 45 L100 52 L125 30 L150 38 L175 18 L200 24 V100 H0Z" fill="url(#sc)" />
      <path d="M0 70 L25 62 L50 66 L75 45 L100 52 L125 30 L150 38 L175 18 L200 24" fill="none" stroke="var(--color-tick)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <path d="M0 80 L40 76 L80 72 L120 66 L160 60 L200 58" fill="none" stroke="var(--color-violet)" strokeWidth="1.6" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
function Gauge() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2">
      <svg viewBox="0 0 120 70" className="w-4/5" aria-hidden>
        <path d="M10 60 A50 50 0 0 1 110 60" fill="none" stroke="var(--color-line)" strokeWidth="10" strokeLinecap="round" />
        <path d="M10 60 A50 50 0 0 1 72 13" fill="none" stroke="var(--color-tick)" strokeWidth="10" strokeLinecap="round" />
        <circle cx="72" cy="13" r="5" fill="var(--color-canvas)" stroke="var(--color-tick)" strokeWidth="2" />
      </svg>
      <div className="flex w-full flex-col items-center gap-1.5">{bar("55%", "bg-line-strong")}{bar("35%")}</div>
    </div>
  );
}
function Diverge() {
  const v = [34, -22, 46, -38, 28, -16, 40];
  return (
    <div className="flex h-full flex-col justify-between">
      {v.map((n, i) => (
        <div key={i} className="relative h-2.5"><span className="absolute inset-y-0 left-1/2 w-px bg-line-strong" /><span className={`absolute inset-y-0 rounded-full ${n > 0 ? "bg-up/70" : "bg-down/70"}`} style={n > 0 ? { left: "50%", width: `${n}%` } : { right: "50%", width: `${-n}%` }} /></div>
      ))}
    </div>
  );
}
function Table() {
  return (
    <div className="flex h-full flex-col gap-1.5">
      <div className="grid grid-cols-4 gap-2">{[0, 1, 2, 3].map((i) => <span key={i} className="h-2 rounded-full bg-line-strong" />)}</div>
      {[0, 1, 2, 3, 4].map((r) => <div key={r} className="grid grid-cols-4 items-center gap-2"><span className="h-2 rounded-full bg-raised" /><span className="h-2 rounded-full bg-raised" /><span className={`h-2 rounded-full ${r % 2 ? "bg-down/50" : "bg-up/50"}`} /><span className="h-4 rounded-full bg-tick/20" /></div>)}
    </div>
  );
}
function Donut() {
  return (
    <div className="flex h-full items-center gap-3">
      <svg viewBox="0 0 80 80" className="h-full max-h-24 shrink-0" aria-hidden>
        <g transform="rotate(-90 40 40)" fill="none" strokeWidth="14">
          <circle cx="40" cy="40" r="26" stroke="var(--color-tick)" strokeDasharray="70 164" />
          <circle cx="40" cy="40" r="26" stroke="var(--color-warn)" strokeDasharray="42 164" strokeDashoffset="-72" />
          <circle cx="40" cy="40" r="26" stroke="var(--color-wallet)" strokeDasharray="30 164" strokeDashoffset="-116" />
          <circle cx="40" cy="40" r="26" stroke="var(--color-line-strong)" strokeDasharray="18 164" strokeDashoffset="-148" />
        </g>
      </svg>
      <div className="flex flex-1 flex-col gap-2">{["bg-tick", "bg-warn", "bg-wallet", "bg-line-strong"].map((c) => <div key={c} className="flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${c}`} />{bar("70%")}</div>)}</div>
    </div>
  );
}
function Statement() {
  return (
    <div className="flex h-full flex-col justify-between">
      {[0, 1, 2, 3, 4].map((i) => <div key={i} className="flex items-center gap-2">{bar(`${52 - i * 5}%`)}<span className="ml-auto h-2 w-12 rounded-full bg-raised" /><span className={`h-3 w-3 rounded-full ${i === 3 ? "bg-warn/70" : "bg-up/70"}`} /></div>)}
    </div>
  );
}
function Bars() {
  const w = ["92%", "78%", "70%", "52%", "40%", "28%"];
  return <div className="flex h-full flex-col justify-between">{w.map((x, i) => <div key={i} className="flex items-center gap-2"><span className="h-2 w-10 rounded-full bg-line-strong" /><span className="h-2.5 rounded-full bg-gradient-to-r from-tick-2 to-tick" style={{ width: x }} /></div>)}</div>;
}

const PREVIEW = { verdict: Verdict, levels: Levels, heat: Heat, feed: Feed, chart: Chart, gauge: Gauge, diverge: Diverge, table: Table, donut: Donut, statement: Statement, bars: Bars } as const;
type Kind = keyof typeof PREVIEW;

const SETS: { id: "crypto" | "stocks"; label: string; accent: string; tools: { name: string; desc: string; kind: Kind }[] }[] = [
  {
    id: "crypto", label: "AQUANT CRYPTO", accent: "text-wallet border-wallet/50 bg-wallet/10",
    tools: [
      { name: "AI Analyst", desc: "Arah, keyakinan, alasan, dan rencana trading satu koin", kind: "verdict" },
      { name: "Heatmap Likuidasi", desc: "Di harga mana posisi besar rawan terpaksa ditutup", kind: "heat" },
      { name: "Live Whale Feed", desc: "Transaksi pemain besar begitu terjadi", kind: "feed" },
      { name: "Funding & Open Interest", desc: "Seberapa ramai taruhan satu arah", kind: "chart" },
      { name: "On-Chain Flow", desc: "Uang masuk dan keluar bursa dan wallet", kind: "diverge" },
      { name: "Intelijen lintas pasar", desc: "Rezim pasar dari makro, kripto, dan derivatif", kind: "gauge" },
    ],
  },
  {
    id: "stocks", label: "AQUANT STOCKS", accent: "text-tick border-tick/50 bg-tick/10",
    tools: [
      { name: "Analisis saham", desc: "Penilaian, rencana trading, dan level harga per emiten", kind: "levels" },
      { name: "Eagle Eye", desc: "Saham yang didukung banyak alat sekaligus", kind: "bars" },
      { name: "Laporan Keuangan", desc: "Ringkasan laporan resmi dan kualitas labanya", kind: "statement" },
      { name: "Struktur pemilik", desc: "Siapa memegang saham dan bagaimana porsinya", kind: "donut" },
      { name: "Arus asing", desc: "Beli dan jual bersih investor asing", kind: "diverge" },
      { name: "Screener IDX", desc: "Menyaring ratusan saham dengan syarat Anda", kind: "table" },
    ],
  },
];

export function ToolShowcase() {
  const [tab, setTab] = useState<"crypto" | "stocks">("crypto");
  const set = SETS.find((s) => s.id === tab)!;
  return (
    <section aria-labelledby="pratinjau" className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="pratinjau" className="text-[20px] font-extrabold tracking-tight sm:text-[24px]">Seperti inilah alat-alatnya</h2>
          <p className="mt-1 text-[13.5px] text-fg-dim">Dua ruang kerja, satu akun. Pilih salah satu untuk melihat cuplikan alatnya.</p>
        </div>
        <div role="tablist" aria-label="Ruang kerja" className="flex gap-1 rounded-full border border-line/50 bg-surface/60 p-1">
          {SETS.map((s) => (
            <button key={s.id} role="tab" aria-selected={tab === s.id} onClick={() => setTab(s.id)} className={`rounded-full border px-4 py-1.5 text-[12.5px] font-bold transition ${tab === s.id ? s.accent : "border-transparent text-fg-dim hover:text-fg"}`}>{s.id === "crypto" ? "Crypto" : "Stocks"}</button>
          ))}
        </div>
      </div>

      <div className="mt-4 overflow-hidden rounded-3xl border border-line/50 bg-surface/50 backdrop-blur">
        <div className="flex items-center gap-2 border-b border-line/50 bg-canvas/60 px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-down/70" /><span className="h-2.5 w-2.5 rounded-full bg-warn/70" /><span className="h-2.5 w-2.5 rounded-full bg-up/70" />
          <span className="ml-3 rounded-md bg-raised/70 px-3 py-0.5 text-[11.5px] text-fg-dim">{set.label}</span>
        </div>
        <ul role="tabpanel" className="grid gap-3 p-3 sm:grid-cols-2 sm:p-4 lg:grid-cols-3">
          {set.tools.map((t) => {
            const P = PREVIEW[t.kind];
            return (
              <li key={t.name} className="group rounded-2xl border border-line/40 bg-canvas/50 p-3 transition duration-300 hover:border-tick/40">
                <div className="h-32 rounded-xl border border-line/40 bg-panel p-3"><P /></div>
                <p className="mt-3 text-[14px] font-bold leading-tight">{t.name}</p>
                <p className="mt-0.5 text-[12.5px] leading-snug text-fg-dim">{t.desc}</p>
              </li>
            );
          })}
        </ul>
        <p className="border-t border-line/50 px-4 py-2 text-[11.5px] text-fg-faint">Cuplikan menunjukkan tata letak alat, bukan data pasar. Angka sebenarnya tampil setelah Anda masuk.</p>
      </div>
    </section>
  );
}
