"use client";

import { useMemo } from "react";
import { Panel } from "@/components/ui";
import { sectorStats, type SectorStat } from "@/lib/stocks/market";
import { AiButton } from "./AiResult";
import { Gate, SourceBar, rp, sign, toneCls, useIdx } from "./shared";

const PHASE_CLS: Record<SectorStat["phase"], string> = { Memimpin: "text-up", Menguat: "text-tick", Melemah: "text-warn", Tertinggal: "text-down", "Data kurang": "text-fg-faint" };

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
          <Panel title="Ringkasan" meta="aturan, bukan prediksi">
            <p className="p-4 text-fg-dim">
              Sektor terkuat berdasarkan performa 1 dan 3 bulan: <b className="text-fg">{ranked[0].sector}</b> (skor {ranked[0].rs}). Terlemah: <b className="text-fg">{ranked.at(-1)!.sector}</b> (skor {ranked.at(-1)!.rs}).
              Skor adalah peringkat relatif antar sektor (0–100), bukan sinyal beli atau jual.
            </p>
          </Panel>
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
                {stats.map((s) => (
                  <tr key={s.sector}>
                    <td className="px-3 py-2 font-medium">{s.sector}</td>
                    <td className="px-3 py-2 text-fg-dim">{s.count}</td>
                    <td className="px-3 py-2 text-fg-dim">{rp(s.mcap)}</td>
                    <td className={`px-3 py-2 font-mono ${toneCls(s.chW)}`}>{sign(s.chW, 2)}</td>
                    <td className={`px-3 py-2 font-mono ${toneCls(s.m1)}`}>{sign(s.m1)}</td>
                    <td className={`px-3 py-2 font-mono ${toneCls(s.m3)}`}>{sign(s.m3)}</td>
                    <td className={`px-3 py-2 font-mono ${toneCls(s.ytd)}`}>{sign(s.ytd)}</td>
                    <td className="px-3 py-2 font-mono text-fg-dim">{s.breadth == null ? "–" : `${s.breadth.toFixed(0)}%`}</td>
                    <td className="px-3 py-2 font-mono text-fg-dim">{s.pe == null ? "–" : `${s.pe.toFixed(1)}×`}</td>
                    <td className="px-3 py-2 font-mono text-fg-dim">{s.pb == null ? "–" : `${s.pb.toFixed(2)}×`}</td>
                    <td className="px-3 py-2 font-mono">{s.rs ?? "–"}</td>
                    <td className={`px-3 py-2 ${PHASE_CLS[s.phase]}`}>{s.phase}</td>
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
