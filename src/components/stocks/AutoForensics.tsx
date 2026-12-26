"use client";

import { Check, Minus, TriangleAlert, X } from "lucide-react";
import { Notice, Panel } from "@/components/ui";
import type { Detail } from "./useDetail";

type Lv = "ok" | "warn" | "bad" | "na";
const STY: Record<Lv, { card: string; chip: string; label: string; Icon: typeof Check }> = {
  ok: { card: "border-up/25 hover:border-up/50", chip: "bg-up/15 text-up", label: "Sehat", Icon: Check },
  warn: { card: "border-warn/30 hover:border-warn/50", chip: "bg-warn/15 text-warn", label: "Waspada", Icon: TriangleAlert },
  bad: { card: "border-down/30 hover:border-down/50", chip: "bg-down/15 text-down", label: "Perlu dicek", Icon: X },
  na: { card: "border-line/50", chip: "bg-canvas/60 text-fg-faint", label: "Tidak berlaku", Icon: Minus },
};

/** Forensik satu periode dari fundamental otomatis. Beneish/Piotroski penuh ada di mode lanjutan (dua tahun). */
export function AutoForensicsPanel({ d }: { d: Detail }) {
  const f = d.forensics;
  const any = f.checks.some((c) => c.level !== "na");
  const n = (l: Lv) => f.checks.filter((c) => c.level === l).length;
  const used = f.checks.length - n("na");
  const pio = f.piotroski;
  return (
    <Panel title="Forensik & kualitas keuangan otomatis" meta="periode terbaru">
      {!any && <Notice>Data fundamental belum tersedia dari sumber untuk emiten ini, jadi tidak ada hasil yang bisa dihitung.</Notice>}
      <div className="flex flex-col gap-4 p-4">
        {any && (
          <>
            <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
              <span className="text-fg-dim">Dari {used} pemeriksaan:</span>
              <span className="rounded-full bg-up/15 px-2.5 py-1 font-semibold text-up">{n("ok")} sehat</span>
              {n("warn") > 0 && <span className="rounded-full bg-warn/15 px-2.5 py-1 font-semibold text-warn">{n("warn")} waspada</span>}
              {n("bad") > 0 && <span className="rounded-full bg-down/15 px-2.5 py-1 font-semibold text-down">{n("bad")} perlu dicek</span>}
            </div>
            <ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {f.checks.map((c) => {
                const s = STY[c.level as Lv] ?? STY.na;
                return (
                  <li key={c.name} className={`flex flex-col gap-2 rounded-2xl border bg-canvas/40 p-3.5 transition-colors ${s.card}`}>
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[13px] font-semibold leading-tight">{c.name}</p>
                      <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${s.chip}`}><s.Icon className="h-3 w-3" aria-hidden />{s.label}</span>
                    </div>
                    <p className="font-mono text-[22px] font-bold leading-none">{c.value}</p>
                    <p className="text-[12px] leading-snug text-fg-dim">{c.note}</p>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {pio && (
          <div className="rounded-2xl border border-line/50 bg-canvas/40 p-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[13px] font-semibold">Piotroski parsial</p>
              <p className="font-mono text-[13px]"><b className="text-[18px] text-fg">{pio.score}</b><span className="text-fg-dim">/{pio.of} lolos</span></p>
            </div>
            <div className="mt-2 flex gap-1" aria-hidden>
              {pio.signals.map((s) => <span key={s.name} className={`h-1.5 flex-1 rounded-full ${s.pass ? "bg-up" : "bg-down/60"}`} />)}
            </div>
            <ul className="mt-2.5 flex flex-wrap gap-1.5">
              {pio.signals.map((s) => (
                <li key={s.name} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] ${s.pass ? "bg-up/10 text-up" : "bg-down/10 text-down"}`}>
                  {s.pass ? <Check className="h-3 w-3" aria-hidden /> : <X className="h-3 w-3" aria-hidden />}{s.name}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11.5px] text-fg-faint">Skor 9 sinyal penuh butuh dua tahun data.</p>
          </div>
        )}
        {f.notes.map((t) => <p key={t} className="text-[12px] leading-snug text-fg-faint">{t}</p>)}
      </div>
    </Panel>
  );
}
