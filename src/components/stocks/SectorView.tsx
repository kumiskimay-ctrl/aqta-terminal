"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Panel } from "@/components/ui";
import { median, sectorStats, type SectorStat } from "@/lib/stocks/market";
import type { IdxRow } from "@/app/api/idx/route";
import { AiButton } from "./AiResult";
import { Gate, SourceBar, rp, sign, toneCls, useIdx } from "./shared";

const PHASE_CLS: Record<SectorStat["phase"], string> = {
  Memimpin: "border-up/40 bg-up/10 text-up",
  Menguat: "border-tick/40 bg-tick/10 text-tick",
  Melemah: "border-warn/40 bg-warn/10 text-warn",
  Tertinggal: "border-down/40 bg-down/10 text-down",
  "Data kurang": "border-line-strong bg-raised text-fg-faint",
};

/** Batang horizontal 0–100 dengan angka di sebelahnya. */
function Meter({ v, cls, suffix = "" }: { v: number | null; cls: string; suffix?: string }) {
  if (v == null) return <span className="text-fg-faint">–</span>;
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-raised"><div className={`h-full rounded-full ${cls}`} style={{ width: `${Math.max(2, Math.min(100, v))}%` }} /></div>
      <span className="font-mono text-[12.5px]">{v.toFixed(0)}{suffix}</span>
    </div>
  );
}

type SortKey = "mcap" | "ch" | "m1" | "m3" | "ytd" | "pe" | "pb" | "dy";
const SORTS: [SortKey, string][] = [["mcap", "Market cap"], ["ch", "Hari ini"], ["m1", "1 bulan"], ["m3", "3 bulan"], ["ytd", "YTD"], ["pe", "PER"], ["pb", "PBV"], ["dy", "Dividen"]];

/** Daftar saham satu sektor; klik saham untuk membuka semua analisisnya. */
function SectorStocks({ name, rows, stat, onBack, onOpen }: { name: string; rows: IdxRow[]; stat: SectorStat | undefined; onBack: () => void; onOpen: (code: string) => void }) {
  const [key, setKey] = useState<SortKey>("mcap"); const [q, setQ] = useState("");
  const list = useMemo(() => rows.filter((r) => r.sector === name), [rows, name]);
  const med1 = useMemo(() => median(list.map((r) => r.m1).filter((x): x is number => x != null)), [list]);
  const shown = useMemo(() => {
    const t = q.trim().toUpperCase();
    return list.filter((r) => !t || r.code.includes(t) || r.name.toUpperCase().includes(t)).sort((a, b) => ((b[key] as number | null) ?? -Infinity) - ((a[key] as number | null) ?? -Infinity));
  }, [list, key, q]);
  const up = list.filter((r) => (r.ch ?? 0) > 0).length, down = list.filter((r) => (r.ch ?? 0) < 0).length;
  return (
    <Panel title={`Saham di sektor ${name}`} meta={`${list.length} emiten`}>
      <div className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn" onClick={onBack}>← Semua sektor</button>
          {stat && <span className={`rounded-full border px-2 py-0.5 text-[11.5px] font-semibold ${PHASE_CLS[stat.phase]}`}>{stat.phase}</span>}
          <span className="text-[12.5px] text-fg-dim"><b className="text-up">{up}</b> naik · <b className="text-down">{down}</b> turun hari ini</span>
          <input className="input ml-auto w-44" value={q} placeholder="Cari kode atau nama" onChange={(e) => setQ(e.target.value)} />
          <select className="input w-36" value={key} onChange={(e) => setKey(e.target.value as SortKey)} aria-label="Urutkan"><option disabled>Urutkan</option>{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </div>
        <p className="text-[12px] text-fg-faint">Klik sebuah saham untuk membuka semua analisisnya: penilaian, quant, grafik, laporan keuangan, valuasi, forensik, akumulasi atau distribusi, pemilik, dan lainnya.</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-[13px]">
            <thead className="text-fg-faint"><tr>{["Saham", "Harga", "Hari ini", "1 bln", "vs sektor", "3 bln", "YTD", "PER", "PBV", "Mkt cap"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line/70">
              {shown.map((r) => {
                const d = r.m1 != null && med1 != null ? r.m1 - med1 : null;
                return (
                  <tr key={r.code} onClick={() => onOpen(r.code)} className="cursor-pointer hover:bg-raised/40">
                    <td className="px-3 py-2"><div className="font-semibold">{r.code}</div><div className="max-w-[14rem] truncate text-[11.5px] text-fg-faint">{r.name}</div></td>
                    <td className="px-3 py-2 font-mono">{r.price == null ? "–" : r.price.toLocaleString("id-ID")}</td>
                    <td className={`px-3 py-2 font-mono ${toneCls(r.ch)}`}>{sign(r.ch, 2)}</td>
                    <td className={`px-3 py-2 font-mono ${toneCls(r.m1)}`}>{sign(r.m1)}</td>
                    <td className={`px-3 py-2 font-mono text-[12px] ${toneCls(d)}`}>{d == null ? "–" : `${d > 0 ? "unggul" : "tertinggal"} ${Math.abs(d).toFixed(1)}`}</td>
                    <td className={`px-3 py-2 font-mono ${toneCls(r.m3)}`}>{sign(r.m3)}</td>
                    <td className={`px-3 py-2 font-mono ${toneCls(r.ytd)}`}>{sign(r.ytd)}</td>
                    <td className="px-3 py-2 font-mono text-fg-dim">{r.pe == null || r.pe <= 0 ? "–" : `${r.pe.toFixed(1)}×`}</td>
                    <td className="px-3 py-2 font-mono text-fg-dim">{r.pb == null || r.pb <= 0 ? "–" : `${r.pb.toFixed(2)}×`}</td>
                    <td className="px-3 py-2 text-fg-dim">{rp(r.mcap)}</td>
                  </tr>
                );
              })}
              {shown.length === 0 && <tr><td colSpan={10} className="px-3 py-6 text-center text-fg-faint">Tidak ada saham yang cocok.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </Panel>
  );
}

/** Intelijen sektor IDX: kekuatan relatif, breadth, dan valuasi median dari data screener. */
export function SectorView() {
  const { data, error } = useIdx();
  const router = useRouter();
  const picked = useSearchParams().get("sektor") ?? "";
  const stats = useMemo(() => (data ? sectorStats(data.rows) : []), [data]);
  const ranked = useMemo(() => [...stats].filter((s) => s.rs != null).sort((a, b) => b.rs! - a.rs!), [stats]);
  return (
    <Gate data={data} error={error}>
      <div className="flex flex-col gap-3">
        <SourceBar data={data} error={error} />
        <AiButton body={{ kind: "sector" }} label="Analisis AI sektor" />
        {ranked.length >= 2 && (
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-up/30 bg-up/5 p-3"><p className="text-[11.5px] text-fg-dim">Sektor terkuat</p><p className="mt-0.5 text-[15px] font-semibold text-up">{ranked[0].sector}</p><p className="font-mono text-[12px] text-fg-dim">skor {ranked[0].rs}</p></div>
            <div className="rounded-2xl border border-down/30 bg-down/5 p-3"><p className="text-[11.5px] text-fg-dim">Sektor terlemah</p><p className="mt-0.5 text-[15px] font-semibold text-down">{ranked.at(-1)!.sector}</p><p className="font-mono text-[12px] text-fg-dim">skor {ranked.at(-1)!.rs}</p></div>
            <div className="rounded-2xl border border-line bg-raised/40 p-3"><p className="text-[11.5px] text-fg-dim">Memimpin / Tertinggal</p><p className="mt-0.5 font-mono text-[15px] font-semibold"><span className="text-up">{stats.filter((x) => x.phase === "Memimpin").length}</span> <span className="text-fg-faint">/</span> <span className="text-down">{stats.filter((x) => x.phase === "Tertinggal").length}</span></p><p className="text-[12px] text-fg-faint">skor = peringkat relatif, bukan sinyal</p></div>
          </div>
        )}
        {picked && data && <SectorStocks name={picked} rows={data.rows} stat={stats.find((x) => x.sector === picked)} onBack={() => router.replace("/stocks?tab=sektor", { scroll: false })} onOpen={(c) => router.push(`/stocks?tab=saham&kode=${c}&sektor=${encodeURIComponent(picked)}`)} />}
        <Panel title="Sektor IDX" meta={picked ? `${stats.length} sektor · klik sektor lain untuk berpindah` : `${stats.length} sektor · klik sektor untuk melihat sahamnya`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-[13px]">
              <thead className="text-fg-faint">
                <tr>
                  {["Sektor", "Emiten", "Mkt cap", "Hari ini*", "1 bln", "3 bln", "YTD", "Breadth", "PER", "PBV", "Skor", "Fase"].map((h) => (
                    <th key={h} className="px-3 py-2 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {[...stats].sort((a, b) => (b.rs ?? -1) - (a.rs ?? -1)).map((s) => (
                  <tr key={s.sector} onClick={() => { router.replace(`/stocks?tab=sektor&sektor=${encodeURIComponent(s.sector)}`, { scroll: false }); window.scrollTo({ top: 0, behavior: "smooth" }); }} className={`cursor-pointer hover:bg-raised/40 ${s.sector === picked ? "bg-tick/10" : ""}`}>
                    <td className="px-3 py-2 font-medium">{s.sector} <span className="text-fg-faint">›</span></td>
                    <td className="px-3 py-2 text-fg-dim">{s.count}</td>
                    <td className="px-3 py-2 text-fg-dim">{rp(s.mcap)}</td>
                    <td className={`px-3 py-2 font-mono ${toneCls(s.chW)}`}>{sign(s.chW, 2)}</td>
                    <td className={`px-3 py-2 font-mono ${toneCls(s.m1)}`}>{sign(s.m1)}</td>
                    <td className={`px-3 py-2 font-mono ${toneCls(s.m3)}`}>{sign(s.m3)}</td>
                    <td className={`px-3 py-2 font-mono ${toneCls(s.ytd)}`}>{sign(s.ytd)}</td>
                    <td className="px-3 py-2"><Meter v={s.breadth} cls={s.breadth != null && s.breadth >= 50 ? "bg-up" : "bg-down"} suffix="%" /></td>
                    <td className="px-3 py-2 font-mono text-fg-dim">{s.pe == null ? "–" : `${s.pe.toFixed(1)}×`}</td>
                    <td className="px-3 py-2 font-mono text-fg-dim">{s.pb == null ? "–" : `${s.pb.toFixed(2)}×`}</td>
                    <td className="px-3 py-2"><Meter v={s.rs} cls={s.rs != null && s.rs >= 60 ? "bg-up" : s.rs != null && s.rs >= 40 ? "bg-warn" : "bg-down"} /></td>
                    <td className="px-3 py-2"><span className={`rounded-full border px-2 py-0.5 text-[11.5px] font-semibold ${PHASE_CLS[s.phase]}`}>{s.phase}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-line/70 px-4 py-3 text-[12px] text-fg-faint">
            *Hari ini: rata-rata berbobot market cap. 1 bln, 3 bln, YTD, PER, PBV: median emiten (PER dan PBV negatif dibuang). Breadth: persen saham yang naik hari ini. Sektor dengan kurang dari 3 emiten atau data performa kosong ditandai "Data kurang".
            Fase: Memimpin = 1 dan 3 bulan di atas median antar sektor; Menguat = 1 bulan kuat, 3 bulan lemah; Melemah = sebaliknya; Tertinggal = keduanya di bawah.
          </p>
        </Panel>
      </div>
    </Gate>
  );
}
