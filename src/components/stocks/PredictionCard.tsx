"use client";

import { useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Minus, ShieldCheck, ShieldAlert, Target } from "lucide-react";
import { Notice } from "@/components/ui";
import type { Prediction } from "@/lib/stocks/prediction";

const T = {
  Naik: { cls: "border-up/50 bg-up/10", txt: "text-up", Icon: ArrowUpRight, label: "Cenderung NAIK" },
  Turun: { cls: "border-down/50 bg-down/10", txt: "text-down", Icon: ArrowDownRight, label: "Cenderung TURUN" },
  Netral: { cls: "border-line bg-surface", txt: "text-fg-dim", Icon: Minus, label: "NETRAL: belum ada arah yang terbukti" },
} as const;
const pct = (x: number) => `${(x * 100).toFixed(0)}%`;
const rp = (x: number) => new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(x);

export function PredictionCard({ code }: { code: string }) {
  const [d, setD] = useState<{ p: Prediction } | null>(null); const [e, setE] = useState<string | null>(null);
  useEffect(() => { let alive = true; setD(null); setE(null); fetch(`/api/stocks/prediksi?code=${code}`).then(async (r) => { const j = await r.json(); if (!alive) return; if (!r.ok) setE(j.error ?? "Gagal"); else setD(j); }).catch(() => alive && setE("Gagal memuat prediksi.")); return () => { alive = false; }; }, [code]);
  if (e) return <Notice error>{e}</Notice>;
  if (!d) return <Notice>Menghitung prediksi arah {code}...</Notice>;
  const p = d.p, t = T[p.dir], h = p.hist;
  return (
    <section className={`rounded-2xl border p-5 ${t.cls}`}>
      <div className="flex flex-wrap items-start gap-4">
        <div className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-canvas/50 ${t.txt}`}><t.Icon size={30} strokeWidth={2.2} /></div>
        <div className="min-w-0 flex-1">
          <div className="text-[11.5px] uppercase tracking-wide text-fg-faint">Prediksi arah {p.horizon} hari bursa ke depan</div>
          <div className={`text-[22px] font-semibold leading-tight ${t.txt}`}>{t.label}</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11.5px]">
            <span className="rounded-full bg-canvas/50 px-2.5 py-0.5">Keyakinan: <b>{p.confidence}</b></span>
            {p.range && <span className="rounded-full bg-canvas/50 px-2.5 py-0.5">Kisaran wajar ±1σ: Rp{rp(p.range.low)} – Rp{rp(p.range.high)}</span>}
            {p.combined != null && <span className="rounded-full bg-canvas/50 px-2.5 py-0.5 font-mono">skor gabungan {p.combined >= 0 ? "+" : ""}{p.combined.toFixed(2)}</span>}
          </div>
        </div>
      </div>
      {h && h.cond.n >= 15 && (
        <div className="mt-4 rounded-xl bg-canvas/50 p-3">
          <div className="flex items-center gap-1.5 text-[12.5px] font-semibold">{h.significant ? <ShieldCheck size={15} className="text-tick" /> : <ShieldAlert size={15} className="text-warn" />}Uji pada riwayat saham ini</div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-[12px] sm:grid-cols-4">
            <div><div className="text-fg-faint">Kondisi serupa</div><div className="font-mono text-[15px] font-semibold">{h.cond.n}×</div></div>
            <div><div className="text-fg-faint">Naik setelahnya</div><div className="font-mono text-[15px] font-semibold">{pct(h.cond.rate)}</div></div>
            <div><div className="text-fg-faint">Frekuensi dasar</div><div className="font-mono text-[15px] font-semibold">{pct(h.base.rate)}</div></div>
            <div><div className="text-fg-faint">Rentang 95%</div><div className="font-mono text-[15px] font-semibold">{pct(h.cond.lo)}–{pct(h.cond.hi)}</div></div>
          </div>
          <p className="mt-2 text-[11.5px] text-fg-dim">{h.significant ? "Selisih terhadap frekuensi dasar signifikan secara statistik." : "Selisih belum signifikan secara statistik, jadi anggap ini indikasi, bukan bukti."}</p>
        </div>
      )}
      {p.why.length > 0 && <ul className="mt-3 space-y-1 text-[12.5px] text-fg-dim">{p.why.map((x) => <li key={x}>• {x}</li>)}</ul>}
      {(p.agree.length > 0 || p.disagree.length > 0) && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl bg-canvas/40 p-3"><div className="text-[12px] font-semibold text-tick">Tools yang searah ({p.agree.length})</div><div className="mt-1.5 flex flex-wrap gap-1.5">{p.agree.map((a) => <span key={a.name} className="rounded-full border border-line px-2 py-0.5 text-[11.5px]">{a.name}</span>)}{!p.agree.length && <span className="text-[11.5px] text-fg-faint">–</span>}</div></div>
          <div className="rounded-xl bg-canvas/40 p-3"><div className="text-[12px] font-semibold text-warn">Tools yang berlawanan ({p.disagree.length})</div><div className="mt-1.5 flex flex-wrap gap-1.5">{p.disagree.map((a) => <span key={a.name} className="rounded-full border border-line px-2 py-0.5 text-[11.5px]">{a.name}</span>)}{!p.disagree.length && <span className="text-[11.5px] text-fg-faint">tidak ada</span>}</div></div>
        </div>
      )}
      <div className="mt-3 flex items-start gap-1.5 text-[12px] text-fg-dim"><Target size={14} className="mt-0.5 shrink-0" /><div><b>Pembatal skenario:</b> {p.invalidation.slice(0, 2).join(" ")}</div></div>
      <ul className="mt-3 space-y-0.5 text-[11.5px] text-fg-faint">{p.caveats.map((x) => <li key={x}>{x}</li>)}</ul>
    </section>
  );
}
