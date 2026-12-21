"use client";

import type { ReactNode } from "react";
import type { IdxData } from "@/app/api/idx/route";
import { Notice, Panel, freshness, useApi } from "@/components/ui";

export const DISCLAIMER = "Bukan saran investasi. Hasil dihitung otomatis dari data publik yang tertunda; periksa ulang sebelum mengambil keputusan.";

export const idr = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 });
export const rp = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "–" : `Rp${idr.format(n)}`);
export const sign = (n: number | null | undefined, d = 1) => (n == null || !Number.isFinite(n) ? "–" : `${n > 0 ? "+" : ""}${n.toFixed(d)}%`);
export const toneCls = (n: number | null | undefined) => (n == null ? "text-fg-faint" : n > 0 ? "text-up" : n < 0 ? "text-down" : "text-fg-dim");

/** Data IDX bersama dengan penjelasan sumber dan keterlambatan di atas isi. */
export function useIdx() {
  return useApi<IdxData>("/api/idx", 120_000);
}

export function SourceBar({ data, error }: { data: { at: number; stale: boolean } | null; error: string | null }) {
  return (
    <p className="px-1 text-[12px] text-fg-faint">
      Sumber: screener publik TradingView (tidak resmi). Harga tertunda ±10 menit, bukan real-time. Pembaruan: {freshness(data, error)}.
    </p>
  );
}

export function Gate({ data, error, children }: { data: unknown; error: string | null; children: ReactNode }) {
  if (error && !data) return <Panel title="Data tidak tersedia"><Notice error>Gagal memuat data saham: {error}. Coba lagi beberapa saat lagi.</Notice></Panel>;
  if (!data) return <Panel title="Memuat"><Notice>Memuat data saham IDX...</Notice></Panel>;
  return <>{children}</>;
}

export const NUM_INPUT = "h-9 w-full rounded-lg border border-line-strong bg-canvas/60 px-2.5 font-mono text-[13px] outline-none transition focus:border-tick";

export function Field({ label, value, onChange, hint, step = "any" }: { label: string; value: string; onChange: (v: string) => void; hint?: string; step?: string }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block truncate text-[11.5px] text-fg-dim">{label}</span>
      <input inputMode="decimal" type="number" step={step} value={value} onChange={(e) => onChange(e.target.value)} className={NUM_INPUT} />
      {hint && <span className="mt-0.5 block text-[10.5px] text-fg-faint">{hint}</span>}
    </label>
  );
}
