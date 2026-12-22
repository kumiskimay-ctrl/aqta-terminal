"use client";

import { useMemo } from "react";
import { Panel } from "@/components/ui";
import { sectorStats, type SectorStat } from "@/lib/stocks/market";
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

/** Intelijen sektor IDX: kekuatan relatif, breadth, dan valuasi median dari data screener. */
export function SectorView() {
  const { data, error } = useIdx();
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
        <Panel title="Sektor IDX" meta={`${stats.length} sektor`}>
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
                  <tr key={s.sector} className="hover:bg-raised/40">
                    <td className="px-3 py-2 font-medium">{s.sector}</td>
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
