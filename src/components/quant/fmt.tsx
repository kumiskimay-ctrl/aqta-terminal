"use client";

import type { ReactNode } from "react";

/** JSON mengubah NaN menjadi null, jadi semua pemformat menerima null/undefined. */
export const fin = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);
export const f2 = (v: number | null | undefined, d = 2) => (fin(v) ? v.toFixed(d) : "–");
export const pc = (v: number | null | undefined, d = 1) => (fin(v) ? `${(v * 100).toFixed(d)}%` : "–");
export const pcPlain = (v: number | null | undefined, d = 2) => (fin(v) ? `${v.toFixed(d)}%` : "–");
export const tone = (v: number | null | undefined) => (fin(v) ? (v > 0 ? "text-up" : v < 0 ? "text-down" : "text-fg-dim") : "text-fg-dim");
export const day = (ms: number | null | undefined) => (fin(ms) && ms > 0 ? new Date(ms).toISOString().slice(0, 10) : "–");
export const big = (v: number | null | undefined) => (fin(v) ? (Math.abs(v) >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : Math.abs(v) >= 1e3 ? `${(v / 1e3).toFixed(0)}K` : v.toFixed(0)) : "–");

export function Stat({ k, v, cls = "" }: { k: string; v: ReactNode; cls?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-[13px] odd:bg-raised/30">
      <span className="text-fg-dim">{k}</span>
      <span className={`font-mono font-semibold tabular-nums ${cls}`}>{v}</span>
    </div>
  );
}

const COLORS = { up: "var(--color-up)", down: "var(--color-down)", tick: "var(--color-tick)", dim: "var(--color-fg-dim)" };
export function Lines({ series, height = 140, log = false, labels }: { series: { name: string; values: number[]; color: keyof typeof COLORS; dash?: boolean }[]; height?: number; log?: boolean; labels?: string[] }) {
  const W = 900;
  const all = series.flatMap((s) => s.values).filter(fin);
  if (all.length < 2) return <p className="p-4 text-[12px] text-fg-dim">Tidak ada data.</p>;
  const tr = (v: number) => (log ? Math.log(Math.max(v, 1e-9)) : v);
  const min = Math.min(...all.map(tr));
  const max = Math.max(...all.map(tr));
  const span = max - min || 1;
  const y = (v: number) => height - 4 - ((tr(v) - min) / span) * (height - 8);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${height}`} className="w-full" style={{ height }} preserveAspectRatio="none" role="img" aria-label="grafik">
        {series.map((s) => {
          const n = s.values.length;
          const pts = s.values.map((v, i) => (fin(v) ? `${((i / (n - 1)) * W).toFixed(1)},${y(v).toFixed(1)}` : null)).filter(Boolean).join(" ");
          return <polyline key={s.name} points={pts} fill="none" stroke={COLORS[s.color]} strokeWidth={1.6} strokeDasharray={s.dash ? "5 4" : undefined} vectorEffect="non-scaling-stroke" />;
        })}
      </svg>
      <div className="flex flex-wrap gap-x-4 gap-y-1 px-1 pt-1 text-[11px] text-fg-dim">
        {series.map((s) => (
          <span key={s.name} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4" style={{ background: COLORS[s.color] }} />
            {s.name}
          </span>
        ))}
        {labels && <span className="ml-auto font-mono">{labels.join(" → ")}</span>}
      </div>
    </div>
  );
}
