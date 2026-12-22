"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Notice, Panel } from "@/components/ui";
import { f2, pc, Stat, tone } from "@/components/quant/fmt";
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
    <div className="flex flex-col gap-3">
      <Events />
      <Panel title="Pencari analog historis" meta="kondisi serupa di masa lalu dan apa yang terjadi sesudahnya">
        <div className="space-y-2 p-4">
          <div className="flex flex-wrap gap-1.5">{QUICK.map((q) => <button key={q} onClick={() => set(q)} className={`chip cursor-pointer ${q === code ? "!border-tick !text-tick" : ""}`}>{q}</button>)}</div>
          <CodePicker value={code} onChange={set} />
        </div>
      </Panel>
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
    <>
      <Panel title="Event study: apa yang terjadi setelah peristiwa harga" meta={`${d.universe.n} saham · ${day(d.universe.from)} s/d ${day(d.universe.to)} · ${d.tests} pengujian dikoreksi`}>
        <div className="flex flex-wrap gap-1.5 border-b border-line/60 px-4 py-2">{d.events.map((e) => <button key={e.id} onClick={() => setSel(e.id)} className={`chip cursor-pointer ${e.id === ev.id ? "!border-tick !text-tick" : ""}`}>{e.name} <span className="text-fg-faint">({e.n})</span></button>)}</div>
        <p className="px-4 pt-3 text-[12.5px] text-fg-dim">Aturan: {ev.rule}. {ev.n} kejadian pada {ev.stocks} saham, jeda minimal 21 hari per saham.</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-[12.5px]">
            <thead className="text-fg-dim"><tr className="text-left"><th className="px-4 py-1.5 font-normal">Horizon</th><th className="text-right font-normal">n</th><th className="text-right font-normal">Rata-rata</th><th className="text-right font-normal">Median</th><th className="text-right font-normal">Unggul vs universe</th><th className="text-right font-normal">Hit rate</th><th className="text-right font-normal">Selang 95%</th><th className="text-right font-normal">p placebo (terkoreksi)</th><th className="pr-4 text-right font-normal">Signifikan</th></tr></thead>
            <tbody>{ev.stats.map((s) => (
              <tr key={s.h} className="border-t border-line/60">
                <td className="px-4 py-1.5">{s.h} hari</td><td className="text-right font-mono">{s.n}</td>
                <td className={`text-right font-mono ${tone(s.mean)}`}>{pc(s.mean, 2)}</td><td className="text-right font-mono">{pc(s.median, 2)}</td>
                <td className={`text-right font-mono ${tone(s.excessMean)}`}>{pc(s.excessMean, 2)}</td><td className="text-right font-mono">{pc(s.hit, 0)}</td>
                <td className="text-right font-mono text-fg-dim">{pc(s.ciLo, 1)} … {pc(s.ciHi, 1)}</td>
                <td className="text-right font-mono">{f2(s.pPlacebo, 3)} ({f2(s.pAdj, 3)})</td>
                <td className={`pr-4 text-right ${s.significant ? "text-up" : "text-fg-faint"}`}>{s.significant ? "ya" : s.n < 30 ? "sampel kecil" : "tidak"}</td>
              </tr>))}</tbody>
          </table>
        </div>
        <ul className="space-y-0.5 border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">
          <li>Placebo = 200 undian tanggal acak pada saham yang sama; "signifikan" bila p terkoreksi ({d.tests} pengujian) &lt; 0,05 dan n ≥ 30.</li>
          <li>Pembanding = rata-rata return seluruh saham universe pada jendela yang sama, bukan IHSG. Kejadian sering berkelompok di hari yang sama, jadi selang kepercayaan cenderung terlalu sempit.</li>
          <li>Peristiwa keterbukaan informasi, laba, dan perubahan kepemilikan belum diuji karena belum punya histori panjang. Bias survivorship berlaku.</li>
        </ul>
      </Panel>
    </>
  );
}

function Analog({ code }: { code: string }) {
  const d = usePoll<{ status: "ready"; result: AnalogResult }>(`/api/stocks/analog?code=${code}`);
  const router = useRouter();
  if (!d) return <Panel title={`Analog ${code}`}><Notice>Mencari kondisi serupa untuk {code}...</Notice></Panel>;
  if (d.status === "error") return <Panel title={`Analog ${code}`}><Notice error>{d.error}</Notice></Panel>;
  if (d.status === "building") return <Panel title={`Analog ${code}`}><Wait d={d} /></Panel>;
  const r = d.result;
  return (
    <>
      <Panel title={`Kondisi ${code} sekarang`} meta={`${r.used} analog terdekat dari ${r.pool.toLocaleString("id-ID")} kondisi historis`}>
        <div className="grid gap-x-8 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {(Object.keys(r.now) as (keyof typeof r.now)[]).map((k) => <Stat key={k} k={FEAT_NAMES[k]} v={k === "vr" ? `${f2(r.now[k])}×` : pc(r.now[k], 1)} />)}
        </div>
        <div className="overflow-x-auto border-t border-line/60">
          <table className="w-full min-w-[560px] text-[12.5px]">
            <thead className="text-fg-dim"><tr className="text-left"><th className="px-4 py-1.5 font-normal">Setelah analog</th><th className="text-right font-normal">n</th><th className="text-right font-normal">Rata-rata</th><th className="text-right font-normal">Median</th><th className="text-right font-normal">P10 … P90</th><th className="text-right font-normal">Hit rate</th><th className="pr-4 text-right font-normal">Semua kondisi (baseline)</th></tr></thead>
            <tbody>{r.dist.map((x) => (
              <tr key={x.h} className="border-t border-line/60"><td className="px-4 py-1.5">{x.h} hari</td><td className="text-right font-mono">{x.n}</td><td className={`text-right font-mono ${tone(x.mean)}`}>{pc(x.mean, 1)}</td><td className="text-right font-mono">{pc(x.median, 1)}</td><td className="text-right font-mono text-fg-dim">{pc(x.p10, 0)} … {pc(x.p90, 0)}</td><td className="text-right font-mono">{pc(x.hit, 0)}</td><td className="pr-4 text-right font-mono text-fg-dim">{pc(x.baseMean, 1)} · hit {pc(x.baseHit, 0)}</td></tr>))}</tbody>
          </table>
        </div>
        <ul className="space-y-0.5 border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">{r.limits.map((l) => <li key={l}>{l}</li>)}</ul>
      </Panel>
      <Panel title="Analog terdekat" meta="klik untuk membuka saham itu">
        <table className="w-full text-[12.5px]">
          <thead className="text-fg-dim"><tr className="text-left"><th className="px-4 py-1.5 font-normal">Saham</th><th className="font-normal">Tanggal</th><th className="text-right font-normal">Kemiripan</th><th className="text-right font-normal">Setelah 20 hari</th><th className="pr-4 text-right font-normal">Setelah 60 hari</th></tr></thead>
          <tbody>{r.top.map((a) => (
            <tr key={`${a.code}${a.date}`} onClick={() => router.push(`/stocks?tab=grafik&kode=${a.code}`)} className="cursor-pointer border-t border-line/60 hover:bg-raised/40">
              <td className="px-4 py-1.5 font-semibold">{a.code}</td><td>{day(a.date)}</td><td className="text-right font-mono">{pc(a.sim, 0)}</td>
              <td className={`text-right font-mono ${tone(a.f20)}`}>{a.f20 == null ? "–" : pc(a.f20, 1)}</td><td className={`pr-4 text-right font-mono ${tone(a.f60)}`}>{a.f60 == null ? "–" : pc(a.f60, 1)}</td>
            </tr>))}</tbody>
        </table>
      </Panel>
      <div className="flex flex-wrap gap-2"><button className="btn" onClick={() => router.push(`/stocks?tab=detail&kode=${code}`)}>Detail {code}</button><button className="btn" onClick={() => router.push(`/stocks?tab=grafik&kode=${code}`)}>Grafik {code}</button><AiButton body={{ kind: "stock", kode: code }} label={`Analisis AI ${code}`} /></div>
    </>
  );
}
