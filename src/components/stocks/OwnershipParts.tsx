"use client";

import type { ComponentType, ReactNode } from "react";
import { Archive, ArrowLeftRight, Building2, Info, Layers, Lightbulb, Network, Users } from "lucide-react";

export type TabDef<T extends string> = { id: T; label: string; hint: string; Icon: ComponentType<{ className?: string; size?: number }> };

/** Tab berupa kartu: ikon garis, nama pendek, dan satu kalimat "untuk apa". */
export function TabCards<T extends string>({ tabs, value, onChange }: { tabs: TabDef<T>[]; value: T; onChange: (t: T) => void }) {
  return (
    <div role="tablist" aria-label="Alat kepemilikan" className="grid grid-cols-2 gap-2 lg:grid-cols-3 xl:grid-cols-7">
      {tabs.map(({ id, label, hint, Icon }) => {
        const on = id === value;
        return (
          <button key={id} type="button" role="tab" aria-selected={on} onClick={() => onChange(id)}
            className={`flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition ${on ? "border-tick bg-tick/10" : "border-line bg-panel hover:border-fg-faint"}`}>
            <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${on ? "bg-tick text-canvas" : "bg-raised text-fg-dim"}`}><Icon size={15} /></span>
            <span className={`text-[13px] font-semibold leading-tight ${on ? "text-fg" : "text-fg-dim"}`}>{label}</span>
            <span className="text-[11.5px] leading-snug text-fg-faint">{hint}</span>
          </button>
        );
      })}
    </div>
  );
}

export const OWN_TABS: TabDef<"temuan" | "struktur" | "jaringan" | "pemilik" | "perubahan" | "grup" | "treasuri">[] = [
  { id: "temuan", label: "Temuan pasar", hint: "Ringkasan: siapa menguasai, mana yang tipis, ke mana bergerak", Icon: Lightbulb },
  { id: "struktur", label: "Pemilik per saham", hint: "Siapa saja pemegang ≥1% dari satu saham", Icon: Building2 },
  { id: "jaringan", label: "Peta hubungan", hint: "Gambar siapa memegang saham apa", Icon: Network },
  { id: "pemilik", label: "Investor multi-saham", hint: "Satu nama muncul di banyak emiten", Icon: Users },
  { id: "perubahan", label: "Perubahan bulanan", hint: "Siapa masuk, keluar, tambah, kurang", Icon: ArrowLeftRight },
  { id: "grup", label: "Kelompok pemilik", hint: "Emiten yang kemungkinan satu induk", Icon: Layers },
  { id: "treasuri", label: "Treasuri & warkat", hint: "Saham beli kembali dan saham fisik", Icon: Archive },
];

/** Kotak "Cara membaca" ringkas di atas tiap alat. */
export function HowTo({ title = "Cara membaca", children }: { title?: string; children: ReactNode }) {
  return (
    <div className="flex gap-2.5 rounded-xl bg-raised/50 px-3.5 py-3 text-[12.5px] leading-relaxed text-fg-dim">
      <Info size={15} className="mt-0.5 shrink-0 text-tick" />
      <div><b className="text-fg">{title}.</b> {children}</div>
    </div>
  );
}

/** Satu baris daftar dengan batang: kode + nama di kiri, batang, angka di kanan. */
export function BarRow({ code, name, sub, pct, max, color, onOpen, valueLabel }: { code: string; name: string; sub?: string; pct: number; max: number; color: string; onOpen: () => void; valueLabel: string }) {
  const w = max > 0 ? Math.max(2, Math.min(100, (pct / max) * 100)) : 0;
  return (
    <li>
      <button type="button" onClick={onOpen} className="group grid w-full grid-cols-[3.2rem_minmax(0,1fr)_4.2rem] items-center gap-x-3 gap-y-1 rounded-lg px-2 py-2 text-left hover:bg-raised/60 sm:grid-cols-[3.5rem_minmax(0,1fr)_4.5rem]">
        <span className="font-mono text-[13px] font-semibold group-hover:text-tick">{code}</span>
        <span className="min-w-0">
          <span className="block truncate text-[12px] text-fg-dim">{name}</span>
          <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-raised"><span className="block h-full rounded-full" style={{ width: `${w}%`, background: color }} /></span>
          {sub && <span className="mt-1 block text-[11px] text-fg-faint">{sub}</span>}
        </span>
        <span className="text-right font-mono text-[13px] font-semibold">{valueLabel}</span>
      </button>
    </li>
  );
}

/** Legenda warna jenis pemegang untuk batang komposisi. */
export function TypeLegend({ items }: { items: { label: string; color: string; pct: number }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-fg-dim">
      {items.map((i) => <li key={i.label} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />{i.label} <span className="font-mono text-fg-faint">{i.pct.toFixed(1)}%</span></li>)}
    </ul>
  );
}
