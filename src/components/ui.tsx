"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { timeWib } from "@/lib/format";

/** Ambil JSON dari route /api dan segarkan berkala. `url` null berarti belum ada yang diminta. */
export function useApi<T>(url: string | null, refreshMs = 60_000) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setData(null);
    setError(null);
    if (!url) return;
    let alive = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(url);
        const body = (await res.json()) as T & { error?: string };
        if (!alive) return;
        if (!res.ok || body.error) setError(body.error ?? `Permintaan gagal (${res.status})`);
        else {
          setData(body);
          setError(null);
        }
      } catch {
        if (alive) setError("Server terminal tidak menjawab. Pastikan npm run dev masih berjalan.");
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    const id = setInterval(load, refreshMs);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [url, refreshMs]);

  return { data, error, loading };
}

/** Keterangan kanan judul panel: jam pembaruan, atau status muat/gagal. */
export function freshness(data: { at: number; stale: boolean } | null, error: string | null): string {
  if (data) return `${data.stale ? "data lama, " : ""}${timeWib(data.at)} WIB`;
  return error ? "gagal" : "memuat";
}

export function Panel({
  title,
  meta,
  children,
  className = "",
}: {
  title: string;
  meta?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-label={title} className={`panel flex min-h-0 flex-col ${className}`}>
      <h2 className="panel-title">
        <span>{title}</span>
        {meta != null && <span className="panel-meta">{meta}</span>}
      </h2>
      {children}
    </section>
  );
}

/** Pesan pengganti isi panel: memuat, gagal, atau kosong. */
export function Notice({ error, children }: { error?: boolean; children: ReactNode }) {
  return <p className={`px-2.5 py-3 ${error ? "text-down" : "text-fg-dim"}`}>{children}</p>;
}

export function Stat({
  label,
  value,
  sub,
  valueClass = "",
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  valueClass?: string;
}) {
  return (
    <div className="min-w-0 px-2.5 py-2">
      <p className="truncate text-[11px] text-fg-dim">{label}</p>
      <p className={`truncate font-mono text-[15px] font-semibold leading-tight ${valueClass}`}>{value}</p>
      {sub != null && <p className="truncate text-[11px] text-fg-dim">{sub}</p>}
    </div>
  );
}

/** Garis kecil tanpa sumbu untuk bentuk tren; nilai pastinya ada di teks di sebelahnya. */
export function Spark({ values, className = "text-tick" }: { values: number[]; className?: string }) {
  if (values.length < 2) return <div className="h-10" />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values
    .map((v, i) => `${((i / (values.length - 1)) * 100).toFixed(2)},${(28 - ((v - min) / span) * 26).toFixed(2)}`)
    .join(" ");
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden className={`h-10 w-full ${className}`}>
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export interface Column<T> {
  key: string;
  label: string;
  align?: "left" | "right";
  /** Nilai untuk pengurutan; juga ditampilkan bila `render` tidak ada */
  value: (row: T) => number | string | null;
  render?: (row: T) => ReactNode;
  className?: string;
}

/** Tabel padat: klik judul kolom untuk mengurutkan, klik baris untuk memilih. */
export function DataTable<T>({
  rows,
  columns,
  rowKey,
  onSelect,
  initialSort,
  empty = "Tidak ada baris yang cocok.",
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  onSelect?: (row: T) => void;
  initialSort?: { key: string; dir: 1 | -1 };
  empty?: string;
}) {
  const [sort, setSort] = useState(initialSort ?? null);

  const sorted = useMemo(() => {
    const column = sort && columns.find((c) => c.key === sort.key);
    if (!sort || !column) return rows;
    return [...rows].sort((a, b) => {
      const x = column.value(a);
      const y = column.value(b);
      if (x == null) return 1;
      if (y == null) return -1;
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * sort.dir;
    });
  }, [rows, columns, sort]);

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <table className="w-full border-collapse">
        <thead className="sticky top-0 z-10 bg-panel">
          <tr>
            {columns.map((c) => {
              const active = sort?.key === c.key;
              return (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : undefined}
                  className={`border-b border-line p-0 text-[11px] font-normal ${c.align === "right" ? "text-right" : "text-left"}`}
                >
                  <button
                    type="button"
                    onClick={() => setSort({ key: c.key, dir: active ? (sort.dir === 1 ? -1 : 1) : -1 })}
                    className={`w-full whitespace-nowrap px-2 py-1 hover:text-fg ${c.align === "right" ? "text-right" : "text-left"} ${active ? "text-tick" : "text-fg-dim"}`}
                  >
                    {c.label}
                    {active ? (sort.dir === 1 ? " ↑" : " ↓") : ""}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr
              key={rowKey(row)}
              tabIndex={onSelect ? 0 : undefined}
              onClick={onSelect ? () => onSelect(row) : undefined}
              onKeyDown={onSelect ? (e) => e.key === "Enter" && onSelect(row) : undefined}
              className={`h-6 border-b border-line/60 ${onSelect ? "cursor-pointer hover:bg-raised focus-visible:bg-raised" : ""}`}
            >
              {columns.map((c) => (
                <td
                  key={c.key}
                  className={`max-w-56 truncate whitespace-nowrap px-2 ${c.align === "right" ? "text-right font-mono text-[11.5px]" : ""} ${c.className ?? ""}`}
                >
                  {c.render ? c.render(row) : c.value(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {sorted.length === 0 && <Notice>{empty}</Notice>}
    </div>
  );
}

/** Deretan pilihan tunggal berbentuk pil. */
export function Pills<T extends string>({
  options,
  value,
  onChange,
}: {
  options: [T, string][];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {options.map(([id, label]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className="rounded-full px-2 py-px text-[11px] text-fg-dim hover:text-fg aria-pressed:bg-tick aria-pressed:font-semibold aria-pressed:text-canvas"
        >
          {label}
        </button>
      ))}
    </div>
  );
}
