"use client";

import { useMemo, useState } from "react";
import { Delta } from "@/components/ui";

export interface RankItem {
  id: string;
  label: string;
  value: number;
  /** Keterangan kecil di bawah nama */
  sub?: string;
  image?: string;
  change?: number | null;
}

// Kolom bernilai tetap untuk angka, sehingga angka tidak pernah terpotong atau bergeser.
const BASE = "grid items-center gap-x-3 px-3 grid-cols-[1.75rem_minmax(0,1fr)_5.75rem_3.75rem] @lg:grid-cols-[1.75rem_minmax(0,1.1fr)_minmax(0,1.4fr)_5.75rem_3.75rem_3.75rem]";
const WITH_CHANGE = "grid items-center gap-x-3 px-3 grid-cols-[1.75rem_minmax(0,1fr)_5.75rem_3.75rem] @lg:grid-cols-[1.75rem_minmax(0,1.1fr)_minmax(0,1.4fr)_5.75rem_3.75rem_3.75rem_4.25rem]";
const num = "whitespace-nowrap text-right font-mono tabular-nums";

const sharePct = (v: number) => (v >= 0.1 ? `${v.toFixed(1)}%` : "<0,1%");

export function RankBars({
  items,
  format,
  valueLabel = "Nilai",
  changeLabel,
  top = 15,
}: {
  items: RankItem[];
  format: (n: number) => string;
  valueLabel?: string;
  /** Judul kolom perubahan; kosong berarti kolom tidak ditampilkan. */
  changeLabel?: string;
  top?: number;
}) {
  const [all, setAll] = useState(false);
  const { rows, rest, total, max } = useMemo(() => {
    const sorted = [...items].filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
    const total = sorted.reduce((s, i) => s + i.value, 0);
    const collapse = !all && sorted.length > top + 1;
    return { rows: collapse ? sorted.slice(0, top) : sorted, rest: collapse ? sorted.slice(top) : [], total, max: sorted[0]?.value ?? 1 };
  }, [items, all, top]);

  const grid = changeLabel ? WITH_CHANGE : BASE;
  let cum = 0;
  const bar = (v: number) => (
    <span className="block h-2 overflow-hidden rounded-full bg-raised">
      <span className="block h-full rounded-full bg-gradient-to-r from-tick-2 to-tick" style={{ width: `${Math.max(1.5, (v / max) * 100)}%` }} />
    </span>
  );

  return (
    <div className="@container overflow-x-auto">
      <div className="min-w-[320px]">
        <div className={`${grid} py-2 text-xs text-fg-faint`}>
          <span>#</span>
          <span>Nama</span>
          <span className="hidden @lg:block" />
          <span className="text-right">{valueLabel}</span>
          <span className="text-right">Pangsa</span>
          <span className="hidden text-right @lg:block">Kumulatif</span>
          {changeLabel && <span className="hidden text-right @lg:block">{changeLabel}</span>}
        </div>
        {rows.map((r, k) => {
          cum += r.value;
          return (
            <div key={r.id} title={`${r.label}${r.sub ? ` (${r.sub})` : ""}: ${format(r.value)}, ${sharePct((r.value / total) * 100)}`} className={`${grid} border-t border-line/60 py-2 hover:bg-hover`}>
              <span className="font-mono text-xs text-fg-faint">{k + 1}</span>
              <span className="min-w-0">
                <span className="flex min-w-0 items-center gap-2">
                  {r.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={r.image} alt="" className="h-4 w-4 shrink-0 rounded-full" />
                  )}
                  <span className="truncate font-medium">{r.label}</span>
                </span>
                {r.sub && <span className="block truncate text-xs text-fg-dim">{r.sub}</span>}
                <span className="mt-1.5 block @lg:hidden">{bar(r.value)}</span>
              </span>
              <span className="hidden @lg:block">{bar(r.value)}</span>
              <span className={num}>{format(r.value)}</span>
              <span className={`${num} text-tick`}>{sharePct((r.value / total) * 100)}</span>
              <span className={`${num} hidden text-fg-dim @lg:block`}>{((cum / total) * 100).toFixed(0)}%</span>
              {changeLabel && <span className={`${num} hidden @lg:block`}><Delta value={r.change ?? null} /></span>}
            </div>
          );
        })}
        {rest.length > 0 && (
          <div className={`${grid} border-t border-line/60 py-2`}>
            <span className="font-mono text-xs text-fg-faint">–</span>
            <span className="truncate font-medium text-fg-dim">Lainnya ({rest.length})</span>
            <span className="hidden @lg:block">{bar(rest.reduce((s, i) => s + i.value, 0))}</span>
            <span className={num}>{format(rest.reduce((s, i) => s + i.value, 0))}</span>
            <span className={`${num} text-tick`}>{sharePct((rest.reduce((s, i) => s + i.value, 0) / total) * 100)}</span>
            <span className={`${num} hidden text-fg-dim @lg:block`}>100%</span>
            {changeLabel && <span className="hidden @lg:block" />}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/60 px-3 py-2 text-xs text-fg-dim">
          <span>Total {format(total)}. Tiga teratas menguasai {((items.filter((i) => i.value > 0).sort((a, b) => b.value - a.value).slice(0, 3).reduce((s, i) => s + i.value, 0) / total) * 100).toFixed(0)}%.</span>
          {(rest.length > 0 || all) && (
            <button type="button" onClick={() => setAll((v) => !v)} className="rounded-md border border-line px-2 py-1 hover:bg-hover">{all ? "Ringkas" : `Tampilkan semua (${rows.length + rest.length})`}</button>
          )}
        </div>
      </div>
    </div>
  );
}
