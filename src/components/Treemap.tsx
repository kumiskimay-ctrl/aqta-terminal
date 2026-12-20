"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

export interface TreeItem {
  id: string;
  weight: number;
  /** Nilai asli untuk menghitung pangsa bila `weight` sudah ditransformasi (mis. akar kuadrat) */
  value?: number;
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

/** Hitung ukuran font dan baris yang benar-benar muat di dalam kotak, supaya teks tidak terpotong. */
function fitText(item: TreeItem, r: Rect, extraLines: number) {
  const words = item.label.split(/\s+/);
  const longest = Math.max(...words.map((w) => w.length));
  let fs = Math.max(10, Math.min(28, Math.sqrt(r.w * r.h) / 6));
  const maxW = r.w - 10;
  fs = Math.min(fs, maxW / (Math.max(longest, 2) * 0.6));
  for (let k = 0; k < 3; k++) {
    const lines = Math.ceil((item.label.length * fs * 0.58) / maxW);
    const need = lines * fs * 1.15 + extraLines * fs * 0.8;
    if (need <= r.h - 8) break;
    fs *= (r.h - 8) / need;
  }
  return { fs, label: fs >= 9 && r.w > 30 && r.h > 20 };
}

export function Treemap({
  items,
  onSelect,
  range = 8,
  format,
  className = "h-[70dvh]",
  groupSmall,
  formatWeight,
}: {
  items: TreeItem[];
  onSelect?: (item: TreeItem) => void;
  range?: number;
  format: (n: number | null) => ReactNode;
  className?: string;
  /** Gabungkan kotak berpangsa di bawah batas ini (mis. 0.012 = 1,2%) menjadi satu kotak "Lainnya". */
  groupSmall?: number;
  formatWeight?: (n: number) => string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState<{ i: number; x: number; y: number } | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { sorted, rawTotal } = useMemo(() => {
    const all = [...items].filter((i) => i.weight > 0).sort((a, b) => b.weight - a.weight);
    const total = all.reduce((s, i) => s + i.weight, 0);
    const rawTotal = all.reduce((s, i) => s + (i.value ?? i.weight), 0);
    if (!groupSmall || all.length < 4) return { sorted: all, total, rawTotal };
    const keep = all.filter((i, k) => k < 3 || i.weight / total >= groupSmall);
    const rest = all.slice(keep.length);
    if (rest.length < 2) return { sorted: all, total, rawTotal };
    const sum = rest.reduce((s, i) => s + i.weight, 0);
    const rawSum = rest.reduce((s, i) => s + (i.value ?? i.weight), 0);
    const other: TreeItem = { id: "__lainnya", weight: sum, value: rawSum, change: null, label: `Lainnya (${rest.length})`, sub: formatWeight?.(sum), color: "var(--color-raised)" };
    return { sorted: [...keep, other], total, rawTotal };
  }, [items, groupSmall, formatWeight]);

  const rects = useMemo(
    () => (size.w && size.h ? squarify(sorted.map((i) => i.weight), { x: 0, y: 0, w: size.w, h: size.h }) : []),
    [sorted, size],
  );
  const tip = hover ? sorted[hover.i] : null;

  return (
    <div
      ref={host}
      className={`relative w-full overflow-hidden ${className}`}
      onMouseMove={(e) => {
        const b = host.current!.getBoundingClientRect();
        setHover((h) => (h ? { ...h, x: e.clientX - b.left, y: e.clientY - b.top } : h));
      }}
      onMouseLeave={() => setHover(null)}
    >
      {rects.map((r, k) => {
        const item = sorted[k];
        const share = ((item.value ?? item.weight) / rawTotal) * 100;
        const fv = format(item.change);
        const hasValue = r.h > 52 && r.w > 52;
        const { fs, label } = fitText(item, r, hasValue ? (item.sub ? 2 : 1) : 0);
        const shareText = share >= 0.1 ? `${share.toFixed(share < 10 ? 1 : 0)}%` : "<0,1%";
        return (
          <button
            key={item.id}
            type="button"
            aria-label={`${item.label} ${item.sub ?? ""} ${shareText}`}
            onClick={onSelect && item.id !== "__lainnya" ? () => onSelect(item) : undefined}
            onMouseEnter={(e) => {
              const b = host.current!.getBoundingClientRect();
              setHover({ i: k, x: e.clientX - b.left, y: e.clientY - b.top });
            }}
            className="absolute p-px text-white outline-none transition hover:z-10 focus-visible:z-10"
            style={{ left: r.x, top: r.y, width: r.w, height: r.h }}
          >
            <span
              className="flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-[5px] px-1 text-center ring-1 ring-inset ring-white/5 transition hover:brightness-125"
              style={{ background: item.color ?? heatColor(item.change, range), textShadow: "0 1px 2px rgba(0,0,0,.55)" }}
            >
              {label && (
                <>
                  {hasValue && item.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.image} alt="" className="mb-1 rounded-full" style={{ width: fs * 1.1, height: fs * 1.1 }} />
                  )}
                  <span className="max-w-full break-words font-semibold leading-[1.1]" style={{ fontSize: fs }}>{item.label}</span>
                  {hasValue && fv ? <span className="mt-1 font-mono leading-none opacity-95" style={{ fontSize: Math.max(9, fs * 0.55) }}>{fv}</span> : null}
                  {hasValue && item.sub ? <span className="mt-1 font-mono leading-none opacity-80" style={{ fontSize: Math.max(9, fs * 0.5) }}>{item.sub}</span> : null}
                  {r.h > 90 && r.w > 70 ? <span className="mt-1 font-mono leading-none opacity-60" style={{ fontSize: Math.max(9, fs * 0.42) }}>{shareText}</span> : null}
                </>
              )}
            </span>
          </button>
        );
      })}
      {tip && hover && (
        <div
          className="pointer-events-none absolute z-20 min-w-36 rounded-lg border border-line-strong bg-panel/95 px-3 py-2 text-xs shadow-xl backdrop-blur"
          style={{ left: Math.min(hover.x + 14, Math.max(0, size.w - 190)), top: Math.min(hover.y + 14, Math.max(0, size.h - 90)) }}
        >
          <p className="mb-1 font-semibold text-fg">{tip.label}</p>
          {tip.sub && <p className="flex justify-between gap-4"><span className="text-fg-dim">Nilai</span><span className="font-mono">{tip.sub}</span></p>}
          <p className="flex justify-between gap-4"><span className="text-fg-dim">Pangsa</span><span className="font-mono">{(((tip.value ?? tip.weight) / rawTotal) * 100).toFixed(2)}%</span></p>
          {typeof tip.change === "number" && <p className="flex justify-between gap-4"><span className="text-fg-dim">Perubahan</span><span className="font-mono">{tip.change.toFixed(2)}%</span></p>}
          <p className="flex justify-between gap-4"><span className="text-fg-dim">Peringkat</span><span className="font-mono">#{hover.i + 1} dari {sorted.length}</span></p>
        </div>
      )}
    </div>
  );
}
