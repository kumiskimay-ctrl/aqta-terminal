"use client";

import { Notice, Panel } from "@/components/ui";
import type { Detail } from "./useDetail";

const LV = { ok: "text-up", warn: "text-warn", bad: "text-down", na: "text-fg-faint" } as const;
const MARK = { ok: "✓", warn: "!", bad: "✕", na: "–" } as const;

/** Forensik satu periode dari fundamental otomatis. Beneish/Piotroski penuh ada di mode lanjutan (dua tahun, manual). */
export function AutoForensicsPanel({ d }: { d: Detail }) {
  const f = d.forensics;
  const any = f.checks.some((c) => c.level !== "na");
  return (
    <Panel title="Forensik & kualitas keuangan otomatis" meta="periode terbaru">
      {!any && <Notice>Data fundamental belum tersedia dari sumber untuk emiten ini, jadi tidak ada hasil yang bisa dihitung.</Notice>}
      <div className="space-y-3 p-4">
        {any && (
          <ul className="divide-y divide-line/70">
            {f.checks.map((c) => (
              <li key={c.name} className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5 text-[13px]">
                <span className={LV[c.level]}>{MARK[c.level]} <span className="text-fg">{c.name}</span></span>
                <span className="font-mono">{c.value}</span>
                <span className="basis-full text-[12px] text-fg-dim">{c.note}</span>
              </li>
            ))}
          </ul>
        )}
        {f.piotroski && (
          <p className="text-[13px] text-fg-dim">Piotroski parsial: <b className="text-fg">{f.piotroski.score}/{f.piotroski.of}</b> sinyal lolos ({f.piotroski.signals.map((s) => `${s.pass ? "✓" : "✕"} ${s.name}`).join(" · ")}). Skor 9 sinyal penuh butuh dua tahun data.</p>
        )}
        {f.notes.map((n) => <p key={n} className="text-[12px] text-fg-faint">{n}</p>)}
      </div>
    </Panel>
  );
}
