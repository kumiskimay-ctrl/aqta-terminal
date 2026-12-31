"use client";

import { STYLES, STYLE_INFO, type SignalId, type Style } from "@/lib/plan/engine";

export const SIGNAL_CLS: Record<SignalId, string> = {
  beli: "bg-up/15 text-up border-up/40",
  "beli-kecil": "bg-up/10 text-up border-up/25",
  tunggu: "bg-warn/10 text-warn border-warn/30",
  hindari: "bg-down/10 text-down border-down/25",
  jual: "bg-down/15 text-down border-down/40",
};

export function SignalChip({ id, label, big = false }: { id: SignalId; label: string; big?: boolean }) {
  return <span className={`inline-flex items-center rounded-full border font-semibold ${big ? "px-4 py-1.5 text-[16px]" : "px-2.5 py-0.5 text-[11.5px]"} ${SIGNAL_CLS[id]}`}>{label}</span>;
}

/** Pilihan gaya trading: pelanggan memilih sendiri, semua level langsung menyesuaikan. */
export function StyleTabs({ value, onChange }: { value: Style; onChange: (s: Style) => void }) {
  return (
    <div role="tablist" aria-label="Gaya trading" className="inline-flex gap-1 rounded-xl bg-raised/70 p-1">
      {STYLES.map((s) => (
        <button key={s} role="tab" aria-selected={value === s} onClick={() => onChange(s)} title={STYLE_INFO[s].desc}
          className={`rounded-lg px-3 py-1.5 text-left text-[12.5px] font-medium transition ${value === s ? "bg-tick/15 text-tick" : "text-fg-dim hover:text-fg"}`}>
          {STYLE_INFO[s].label}<span className="block text-[10.5px] font-normal opacity-70">{STYLE_INFO[s].horizon}</span>
        </button>
      ))}
    </div>
  );
}

export function priceFmt(x: number): string {
  if (!Number.isFinite(x)) return "–";
  if (x >= 1000) return Math.round(x).toLocaleString("id-ID");
  if (x >= 1) return x.toLocaleString("id-ID", { maximumFractionDigits: 2 });
  return x.toPrecision(3);
}

/** Skala -100 sampai +100: kiri turun, kanan naik. */
export function ScoreBar({ score }: { score: number }) {
  const pos = Math.min(100, Math.max(0, (score + 100) / 2));
  return (
    <div>
      <div className="relative h-2.5 rounded-full bg-gradient-to-r from-down/70 via-raised to-up/70">
        <span className="absolute top-1/2 h-4 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-sm bg-fg shadow" style={{ left: `${pos}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-[10.5px] text-fg-faint"><span>Bear</span><span>Sideways</span><span>Bull</span></div>
    </div>
  );
}
