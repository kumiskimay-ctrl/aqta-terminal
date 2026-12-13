"use client";

import type { ReactNode } from "react";

export const num = (v: string) => {
  const x = parseFloat(v.replace(",", "."));
  return Number.isFinite(x) ? x : 0;
};
export const fmt = (n: number, d = 2) => (Number.isFinite(n) ? n.toLocaleString("en-US", { maximumFractionDigits: d }) : "–");
export const money = (n: number) => `${n < 0 ? "−" : ""}$${fmt(Math.abs(n))}`;
export const toneOf = (n: number) => (n > 0 ? "text-up" : n < 0 ? "text-down" : "text-fg-dim");

export function Field({ label, value, onChange, placeholder, suffix, text }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; suffix?: string; text?: boolean }) {
  return (
    <label className="block min-w-0 text-[11.5px] text-fg-dim">
      {label}
      <span className="relative mt-1 block">
        <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} inputMode={text ? "text" : "decimal"} autoCapitalize={text ? "none" : undefined} autoCorrect={text ? "off" : undefined} spellCheck={text ? false : undefined} className="input h-9 w-full" />
        {suffix && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[11px] text-fg-faint">{suffix}</span>}
      </span>
    </label>
  );
}

export function Row({ k, v, cls = "" }: { k: string; v: ReactNode; cls?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1 text-[12.5px]">
      <span className="text-fg-dim">{k}</span>
      <span className={`font-mono font-semibold ${cls}`}>{v}</span>
    </div>
  );
}

export function SideToggle({ side, onChange }: { side: "LONG" | "SHORT"; onChange: (s: "LONG" | "SHORT") => void }) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-panel/80 p-1">
      {(["LONG", "SHORT"] as const).map((s) => (
        <button
          key={s}
          type="button"
          aria-pressed={side === s}
          onClick={() => onChange(s)}
          className={`rounded-lg py-1.5 text-[12.5px] font-semibold transition ${side === s ? (s === "LONG" ? "bg-up text-canvas" : "bg-down text-canvas") : "text-fg-dim hover:text-fg"}`}
        >
          {s}
        </button>
      ))}
    </div>
  );
}
