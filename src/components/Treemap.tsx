"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

export interface TreeItem {
  id: string;
  weight: number;
  /** Nilai warna, biasanya persen perubahan */
  change: number | null;
  label: string;
  sub?: string;
  image?: string;
  /** Warna tetap (mengabaikan skala perubahan) */
  color?: string;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Algoritma treemap squarified (Bruls dkk.): kotak sedekat mungkin ke persegi. */
function squarify(values: number[], rect: Rect): Rect[] {
  const out: Rect[] = new Array(values.length);
  const total = values.reduce((a, b) => a + b, 0);
  if (!total) return values.map(() => ({ x: 0, y: 0, w: 0, h: 0 }));
  const area = rect.w * rect.h;
  const scaled = values.map((v) => (v / total) * area);
  let { x, y, w, h } = rect;
  let i = 0;
  while (i < scaled.length) {
    const short = Math.min(w, h);
    let row: number[] = [scaled[i]];
    let j = i + 1;
    const worst = (r: number[]) => {
      const s = r.reduce((a, b) => a + b, 0);
      const max = Math.max(...r);
      const min = Math.min(...r);
      return Math.max((short * short * max) / (s * s), (s * s) / (short * short * min));
    };
    while (j < scaled.length && worst([...row, scaled[j]]) <= worst(row)) {
      row = [...row, scaled[j]];
      j++;
    }
    const sum = row.reduce((a, b) => a + b, 0);
    if (w >= h) {
      const cw = sum / h;
      let cy = y;
      row.forEach((v, k) => {
        const ch = v / cw;
        out[i + k] = { x, y: cy, w: cw, h: ch };
        cy += ch;
      });
      x += cw;
      w -= cw;
    } else {
      const ch = sum / w;
      let cx = x;
      row.forEach((v, k) => {
        const cw = v / ch;
        out[i + k] = { x: cx, y, w: cw, h: ch };
        cx += cw;
      });
      y += ch;
      h -= ch;
    }
    i = j;
  }
  return out;
}

/** Warna sel: hijau/merah dengan intensitas mengikuti besar perubahan (jenuh di ±range). */
export function heatColor(change: number | null, range = 8): string {
  if (change == null || !Number.isFinite(change)) return "rgb(40 48 60)";
  const t = Math.min(Math.abs(change) / range, 1);
  const base = [34, 40, 50];
  const target = change >= 0 ? [16, 160, 108] : [210, 52, 76];
  const mix = base.map((b, k) => Math.round(b + (target[k] - b) * (0.25 + 0.75 * t)));
  return `rgb(${mix.join(" ")})`;
}

export function Treemap({
  items,
  onSelect,
  range = 8,
  format,
  className = "h-[70dvh]",
}: {
  items: TreeItem[];
  onSelect?: (item: TreeItem) => void;
  range?: number;
  format: (n: number | null) => ReactNode;
  className?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const sorted = useMemo(() => [...items].filter((i) => i.weight > 0).sort((a, b) => b.weight - a.weight), [items]);
  const rects = useMemo(
    () => (size.w && size.h ? squarify(sorted.map((i) => i.weight), { x: 0, y: 0, w: size.w, h: size.h }) : []),
    [sorted, size],
  );

  return (
    <div ref={host} className={`relative w-full overflow-hidden ${className}`}>
      {rects.map((r, k) => {
        const item = sorted[k];
        const minSide = Math.min(r.w, r.h);
        const big = minSide > 70;
        const show = minSide > 26 && r.w > 34;
        const font = Math.max(9, Math.min(28, Math.sqrt(r.w * r.h) / 6));
        return (
          <button
            key={item.id}
            type="button"
            onClick={onSelect ? () => onSelect(item) : undefined}
            title={`${item.label} ${item.sub ?? ""} ${typeof item.change === "number" ? item.change.toFixed(2) + "%" : ""}`}
            className="absolute flex flex-col items-center justify-center overflow-hidden border border-canvas/70 text-center text-white transition hover:z-10 hover:brightness-125"
            style={{ left: r.x, top: r.y, width: r.w, height: r.h, background: item.color ?? heatColor(item.change, range) }}
          >
            {show && (
              <>
                {big && item.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.image} alt="" className="mb-1 rounded-full" style={{ width: font * 1.2, height: font * 1.2 }} />
                )}
                <span className="font-semibold leading-none" style={{ fontSize: font }}>
                  {item.label}
                </span>
                <span className="mt-1 font-mono leading-none opacity-90" style={{ fontSize: Math.max(8.5, font * 0.55) }}>
                  {format(item.change)}
                </span>
                {big && item.sub && (
                  <span className="mt-1 font-mono leading-none opacity-70" style={{ fontSize: Math.max(8.5, font * 0.45) }}>
                    {item.sub}
                  </span>
                )}
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}
