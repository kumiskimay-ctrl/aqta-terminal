"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Notice, Panel } from "@/components/ui";
import { f2, pc, tone } from "@/components/quant/fmt";
import type { AnalogResult, EventResult } from "@/lib/stocks/eventStudy";
import { FEAT_NAMES } from "@/lib/stocks/eventStudy";
import { AiButton } from "./AiResult";
import { CodePicker } from "./useDetail";

type Building = { status: "building"; progress: { have: number; need: number } };
type Err = { status: "error"; error: string };
const day = (s: number) => new Date(s * 1000).toISOString().slice(0, 10);
const QUICK = ["BBCA", "BBRI", "TLKM", "ASII", "GOTO", "ANTM", "AMMN", "BREN"];

function usePoll<T>(url: string): T | Building | Err | null {
  const [d, setD] = useState<T | Building | Err | null>(null);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    setD(null);
    const load = async () => {
      try {
        const r = await fetch(url);
        if (r.status === 401) { window.location.href = "/login"; return; }
        const b = await r.json();
        if (!alive) return;
        setD(b);
        if (b.status === "building") timer = setTimeout(load, 3000);
      } catch { if (alive) setD({ status: "error", error: "Tidak bisa menghubungi server." }); }
    };
    load();
    return () => { alive = false; clearTimeout(timer); };
  }, [url]);
  return d;
}
const Wait = ({ d }: { d: Building }) => <Notice>Menyiapkan riwayat harga 5 tahun: {d.progress.have}/{d.progress.need} saham. Terisi otomatis.</Notice>;

export function EventView() {
  const params = useSearchParams();
  const router = useRouter();
  const code = (params.get("kode") ?? "BBCA").toUpperCase();
  const set = (c: string) => router.replace(`/stocks?tab=event&kode=${c || "BBCA"}`, { scroll: false });
  return (
    <div className="flex flex-col gap-4">
      <Events />
      <section className="rounded-2xl border border-line bg-gradient-to-br from-surface via-surface to-tick/10 p-5">
        <div className="text-[12px] font-medium text-tick">Pencari analog historis</div>
        <p className="mt-1 text-[18px] font-semibold leading-snug">Pernah ada kondisi seperti {code} sekarang? Apa yang terjadi sesudahnya?</p>
        <p className="mt-1.5 max-w-3xl text-[12.5px] leading-relaxed text-fg-dim">Sistem mencari ribuan kondisi masa lalu yang paling mirip (return, volatilitas, jarak dari puncak, volume), lalu menunjukkan sebaran hasilnya. Ini gambaran pola, bukan ramalan.</p>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">{QUICK.map((q) => <button key={q} onClick={() => set(q)} className={`chip cursor-pointer ${q === code ? "!bg-tick/15 !text-tick" : ""}`}>{q}</button>)}<div className="ml-1"><CodePicker value={code} onChange={set} /></div></div>
      </section>
      <Analog code={code} />
    </div>
  );
}

function Events() {
  const d = usePoll<{ status: "ready"; events: EventResult[]; universe: { n: number; from: number; to: number }; tests: number; dataVersion: string }>("/api/stocks/events");
  const [sel, setSel] = useState<string | null>(null);
  if (!d) return <Panel title="Event study"><Notice>Memuat...</Notice></Panel>;
  if (d.status === "error") return <Panel title="Event study"><Notice error>{d.error}</Notice></Panel>;
  if (d.status === "building") return <Panel title="Event study"><Wait d={d} /></Panel>;
  const ev = d.events.find((e) => e.id === sel) ?? d.events[0];
  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><div><h3 className="text-[16px] font-semibold">Event study: apa yang terjadi setelah peristiwa harga</h3><p className="text-[11.5px] text-fg-faint">{d.universe.n} saham, {day(d.universe.from)} sampai {day(d.universe.to)}, {d.tests} pengujian dikoreksi</p></div></div>
      <div className="mt-3 flex flex-wrap gap-1.5">{d.events.map((e) => <button key={e.id} onClick={() => setSel(e.id)} className={`chip cursor-pointer ${e.id === ev.id ? "!bg-tick/15 !text-tick" : ""}`}>{e.name} <span className="text-fg-faint">{e.n}</span></button>)}</div>
      <p className="mt-3 rounded-xl bg-canvas/50 px-3 py-2 text-[12.5px] text-fg-dim"><b className="text-fg">Aturan:</b> {ev.rule}. Terjadi {ev.n} kali pada {ev.stocks} saham, jeda minimal 21 hari per saham.</p>
      <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">{ev.stats.map((x) => {
        const verdict = x.significant ? { t: "Terbukti signifikan", c: "bg-up/15 text-up" } : x.n < 30 ? { t: "Sampel kecil", c: "bg-raised text-fg-dim" } : { t: "Tidak signifikan", c: "bg-warn/15 text-warn" };
        return (
          <div key={x.h} className="rounded-xl border border-line/70 bg-canvas/40 p-3.5">
            <div className="flex items-center justify-between"><span className="text-[14px] font-semibold">Setelah {x.h} hari</span><span className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${verdict.c}`}>{verdict.t}</span></div>
            <div className={`mt-2 text-[26px] font-semibold leading-none tabular-nums ${tone(x.mean)}`}>{pc(x.mean, 1)}</div>
            <div className="mt-1 text-[11.5px] text-fg-dim">rata-rata hasil dari {x.n} kejadian</div>
            <div className="mt-3 space-y-1.5 text-[12px]">
              <div className="flex justify-between"><span className="text-fg-dim">Unggul dari rata-rata pasar</span><b className={`tabular-nums ${tone(x.excessMean)}`}>{pc(x.excessMean, 1)}</b></div>
              <div className="flex justify-between"><span className="text-fg-dim">Kejadian yang untung</span><b className="tabular-nums">{pc(x.hit, 0)}</b></div>
              <div className="flex justify-between"><span className="text-fg-dim">Nilai tengah</span><b className="tabular-nums">{pc(x.median, 1)}</b></div>
            </div>
            <details className="mt-2 text-[11px] text-fg-faint"><summary className="cursor-pointer hover:text-fg">Detail statistik</summary><p className="mt-1">Selang 95%: {pc(x.ciLo, 1)} sampai {pc(x.ciHi, 1)}. p placebo {f2(x.pPlacebo, 3)} (terkoreksi {f2(x.pAdj, 3)}).</p></details>
          </div>);
      })}</div>
      <details className="mt-3 text-[11.5px] text-fg-faint"><summary className="cursor-pointer hover:text-fg">Cara membaca dan batasannya</summary><ul className="mt-1.5 list-disc space-y-0.5 pl-5">
        <li>Placebo = 200 undian tanggal acak pada saham yang sama. Disebut signifikan bila p terkoreksi ({d.tests} pengujian) di bawah 0,05 dan kejadian minimal 30.</li>
        <li>Pembanding = rata-rata return seluruh saham pada jendela yang sama, bukan IHSG. Kejadian sering berkelompok di hari yang sama, jadi selang kepercayaan cenderung terlalu sempit.</li>
        <li>Peristiwa keterbukaan informasi, laba, dan perubahan kepemilikan belum diuji karena riwayatnya belum panjang. Bias survivorship berlaku.</li></ul></details>
    </section>
  );
}

function Analog({ code }: { code: string }) {
  const d = usePoll<{ status: "ready"; result: AnalogResult }>(`/api/stocks/analog?code=${code}`);
  const router = useRouter();
  if (!d) return <Panel title={`Analog ${code}`}><Notice>Mencari kondisi serupa untuk {code}...</Notice></Panel>;
  if (d.status === "error") return <Panel title={`Analog ${code}`}><Notice error>{d.error}</Notice></Panel>;
  if (d.status === "building") return <Panel title={`Analog ${code}`}><Wait d={d} /></Panel>;
  const r = d.result;
  const d60 = r.dist.find((x) => x.h === 60) ?? r.dist[r.dist.length - 1];
  const gap = d60 ? d60.hit - d60.baseHit : 0;
  const read = !d60 ? "" : gap >= 0.08 ? "lebih sering naik dari biasanya" : gap <= -0.08 ? "lebih jarang naik dari biasanya" : "tidak jauh berbeda dari biasanya";
  const headTone = gap >= 0.08 ? "text-up" : gap <= -0.08 ? "text-down" : "text-fg";
  const lo = Math.min(...r.dist.map((x) => x.p10), 0), hi = Math.max(...r.dist.map((x) => x.p90), 0), span = hi - lo || 1;
  const at = (v: number) => `${((v - lo) / span) * 100}%`;
  return (
    <>
      <section className="rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-[16px] font-semibold">Kondisi {code} sekarang</h3><span className="text-[11.5px] text-fg-faint">{r.used} analog terdekat dari {r.pool.toLocaleString("id-ID")} kondisi historis</span></div>
        {d60 && <p className={`mt-2 max-w-3xl text-[19px] font-semibold leading-snug ${headTone}`}>Dari {d60.n} kondisi serupa, {pc(d60.hit, 0)} naik setelah 60 hari (biasanya {pc(d60.baseHit, 0)}). Artinya {read}.</p>}
        {r.used < 20 && <p className="mt-1 text-[12px] text-warn">Analog yang ditemukan sedikit, jadi gambaran ini kurang kuat.</p>}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">{(Object.keys(r.now) as (keyof typeof r.now)[]).map((k) => <div key={k} className="rounded-xl bg-canvas/50 px-3 py-2"><div className="text-[11.5px] text-fg-dim">{FEAT_NAMES[k]}</div><div className={`text-[17px] font-semibold tabular-nums ${k === "vr" ? "" : tone(r.now[k])}`}>{k === "vr" ? `${f2(r.now[k])}×` : pc(r.now[k], 1)}</div></div>)}</div>
        <p className="mt-4 mb-2 text-[13px] font-medium">Apa yang terjadi sesudahnya pada kondisi serupa</p>
        <div className="grid gap-3 md:grid-cols-2">{r.dist.map((x) => (
          <div key={x.h} className="rounded-xl border border-line/70 bg-canvas/40 p-4">
            <div className="flex items-baseline justify-between"><span className="text-[14px] font-semibold">Setelah {x.h} hari</span><span className="text-[11.5px] text-fg-faint">{x.n} kasus</span></div>
            <div className="mt-2 flex items-baseline gap-2"><span className={`text-[28px] font-semibold leading-none tabular-nums ${tone(x.mean)}`}>{pc(x.mean, 1)}</span><span className="text-[12px] text-fg-dim">rata-rata (biasanya {pc(x.baseMean, 1)})</span></div>
            <div className="mt-3"><div className="mb-1 flex justify-between text-[12px]"><span className="text-fg-dim">Kasus yang untung</span><b className="tabular-nums">{pc(x.hit, 0)} <span className="font-normal text-fg-faint">(biasanya {pc(x.baseHit, 0)})</span></b></div>
              <div className="relative h-2 rounded-full bg-raised"><div className={`h-full rounded-full ${x.hit >= x.baseHit ? "bg-up" : "bg-down"}`} style={{ width: `${Math.min(100, x.hit * 100)}%` }} /><div className="absolute -top-1 h-4 w-0.5 bg-fg" style={{ left: `${Math.min(100, x.baseHit * 100)}%` }} title="Biasanya" /></div></div>
            <div className="mt-3"><div className="mb-1 flex justify-between text-[12px]"><span className="text-fg-dim">Sebaran hasil (10% terburuk sampai 10% terbaik)</span></div>
              <div className="relative h-2 rounded-full bg-raised"><div className="absolute inset-y-0 rounded-full bg-tick/40" style={{ left: at(x.p10), width: `calc(${at(x.p90)} - ${at(x.p10)})` }} /><div className="absolute -top-1 h-4 w-0.5 bg-line-strong" style={{ left: at(0) }} title="Nol" /><div className="absolute -top-0.5 h-3 w-1 rounded bg-fg" style={{ left: at(x.median) }} title={`Median ${pc(x.median, 1)}`} /></div>
              <div className="mt-1 flex justify-between text-[11px] tabular-nums text-fg-dim"><span className={tone(x.p10)}>{pc(x.p10, 0)}</span><span>median {pc(x.median, 1)}</span><span className={tone(x.p90)}>{pc(x.p90, 0)}</span></div></div>
          </div>))}</div>
        <details className="mt-3 text-[11.5px] text-fg-faint"><summary className="cursor-pointer hover:text-fg">Batasan metode</summary><ul className="mt-1.5 list-disc space-y-0.5 pl-5">{r.limits.map((l) => <li key={l}>{l}</li>)}</ul></details>
      </section>
      <section className="rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-[16px] font-semibold">Analog terdekat</h3><span className="text-[11.5px] text-fg-faint">Klik untuk membuka grafik saham itu</span></div>
        <div className="mt-3 grid gap-2 md:grid-cols-2">{r.top.map((a) => (
          <button key={`${a.code}${a.date}`} onClick={() => router.push(`/stocks?tab=grafik&kode=${a.code}`)} className="flex items-center gap-3 rounded-xl border border-line/70 bg-canvas/40 px-3.5 py-2.5 text-left transition hover:border-tick/50 hover:bg-raised/40">
            <div className="w-20 shrink-0"><div className="text-[14px] font-semibold">{a.code}</div><div className="text-[11px] text-fg-faint">{day(a.date)}</div></div>
            <div className="min-w-0 flex-1"><div className="flex justify-between text-[11px] text-fg-dim"><span>Kemiripan</span><span className="tabular-nums">{pc(a.sim, 0)}</span></div><div className="mt-1 h-1.5 rounded-full bg-raised"><div className="h-full rounded-full bg-tick" style={{ width: `${Math.min(100, a.sim * 100)}%` }} /></div></div>
            <div className="flex shrink-0 gap-2 text-right text-[12px] tabular-nums"><div><div className="text-[10px] text-fg-faint">20 hari</div><div className={`font-semibold ${tone(a.f20)}`}>{a.f20 == null ? "–" : pc(a.f20, 1)}</div></div><div><div className="text-[10px] text-fg-faint">60 hari</div><div className={`font-semibold ${tone(a.f60)}`}>{a.f60 == null ? "–" : pc(a.f60, 1)}</div></div></div>
          </button>))}</div>
      </section>
      <div className="flex flex-wrap gap-2"><button className="btn" onClick={() => router.push(`/stocks?tab=detail&kode=${code}`)}>Detail {code}</button><button className="btn" onClick={() => router.push(`/stocks?tab=grafik&kode=${code}`)}>Grafik {code}</button><AiButton body={{ kind: "stock", kode: code }} label={`Analisis AI ${code}`} /></div>
    </>
  );
}
