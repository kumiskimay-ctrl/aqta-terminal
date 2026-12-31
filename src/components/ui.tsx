"use client";

import { useEffect, useMemo, useState, type ReactNode, useRef } from "react";
import { timeWib } from "@/lib/format";

/** Ambil JSON dari route /api dan segarkan berkala. `url` null berarti belum ada yang diminta. */
export function useApi<T>(url: string | null, refreshMs = 60_000, background = false) {
  const bg = useRef(background);
  bg.current = background;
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
        if (res.status === 401) {
          // Sesi login habis: kembali ke halaman login.
          window.location.href = "/login";
          return;
        }
        const body = (await res.json()) as T & { error?: string };
        if (!alive) return;
        if (!res.ok || body.error) setError(body.error ?? `Permintaan gagal (${res.status})`);
        else {
          setData(body);
          setError(null);
        }
      } catch {
        if (alive) setError("Server terminal tidak menjawab. Coba muat ulang halaman.");
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    // Tab tersembunyi tidak meminta data: hemat kuota server.
    const id = setInterval(() => { if (!document.hidden || bg.current) void load(); }, refreshMs);
    // Saat tab dibuka kembali, langsung ambil data terbaru tanpa menunggu putaran berikutnya.
    const onVisible = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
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
  return <p className={`m-3 rounded-xl px-4 py-3 text-[13px] leading-relaxed ${error ? "bg-down/10 text-down" : "bg-raised/40 text-fg-dim"}`}>{children}</p>;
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
    <div className="min-w-0 px-4 py-3">
      <p className="truncate text-[11.5px] text-fg-dim">{label}</p>
      <p className={`mt-0.5 truncate font-mono text-[17px] font-semibold leading-tight tracking-tight ${valueClass}`}>{value}</p>
      {sub != null && <p className="mt-0.5 truncate text-[11.5px] text-fg-dim">{sub}</p>}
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
  /** Sembunyikan di layar sempit */
  hideMobile?: boolean;
  /** Kolom menempel di kiri saat tabel digeser (HP) */
  sticky?: boolean;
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
        <thead className="sticky top-0 z-10 bg-panel/95 backdrop-blur">
          <tr>
            {columns.map((c) => {
              const active = sort?.key === c.key;
              return (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : undefined}
                  className={`border-b border-line p-0 text-[12px] font-medium ${c.align === "right" ? "text-right" : "text-left"} ${c.hideMobile ? "hidden sm:table-cell" : ""} ${c.sticky ? "sticky left-0 z-[2] bg-panel" : ""}`}
                >
                  <button
                    type="button"
                    onClick={() => setSort({ key: c.key, dir: active ? (sort.dir === 1 ? -1 : 1) : -1 })}
                    className={`w-full whitespace-nowrap px-3.5 py-2.5 hover:text-fg ${c.align === "right" ? "text-right" : "text-left"} ${active ? "text-tick" : "text-fg-dim"}`}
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
              className={`h-12 border-b border-line/40 transition-colors hover:bg-raised/40 ${onSelect ? "cursor-pointer focus-visible:bg-raised" : ""}`}
            >
              {columns.map((c) => (
                <td
                  key={c.key}
                  className={`max-w-64 truncate whitespace-nowrap px-3.5 text-[13px] ${c.align === "right" ? "text-right font-medium tabular-nums" : ""} ${c.hideMobile ? "hidden sm:table-cell" : ""} ${c.sticky ? "sticky left-0 z-[1] bg-panel shadow-[1px_0_0_var(--color-line)] sm:shadow-none" : ""} ${c.className ?? ""}`}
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

/**
 * Baris yang bisa digeser (tab, chip). Menggeser item aktif ke tengah saat berubah dan memberi bayangan di tepi
 * yang masih punya isi tersembunyi, supaya pengguna HP tahu masih ada pilihan lain.
 */
export function ScrollRow({ className = "", children, ...rest }: React.HTMLAttributes<HTMLDivElement> & { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ l: false, r: false });
  const measure = () => {
    const el = ref.current;
    if (!el) return;
    const l = el.scrollLeft > 4, r = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setEdge((o) => (o.l === l && o.r === r ? o : { l, r }));
  };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const on = el.querySelector<HTMLElement>('[aria-selected="true"],[aria-pressed="true"],[aria-current="true"]');
    if (on && el.scrollWidth > el.clientWidth) el.scrollTo({ left: on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  });
  return (
    <div ref={ref} onScroll={measure} data-l={edge.l} data-r={edge.r} className={`scroll-fade no-scrollbar overflow-x-auto ${className}`} {...rest}>
      {children}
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
    <ScrollRow className="flex items-center gap-0.5 rounded-xl bg-raised/70 p-0.5">
      {options.map(([id, label]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className="shrink-0 rounded-[10px] px-3 py-1.5 text-[12.5px] whitespace-nowrap text-fg-dim transition hover:text-fg aria-pressed:bg-surface aria-pressed:font-semibold aria-pressed:text-tick aria-pressed:shadow"
        >
          {label}
        </button>
      ))}
    </ScrollRow>
  );
}

/** Tab bergaya segmented control untuk berpindah tampilan dalam satu modul. */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  className = "",
}: {
  tabs: [T, ReactNode][];
  value: T;
  onChange: (next: T) => void;
  className?: string;
}) {
  return (
    <ScrollRow role="tablist" className={`flex gap-1 rounded-2xl border border-line bg-panel/80 p-1 ${className}`}>
      {tabs.map(([id, label]) => (
        <button
          key={id}
          role="tab"
          type="button"
          aria-selected={value === id}
          onClick={() => onChange(id)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-[13px] font-medium whitespace-nowrap text-fg-dim transition hover:text-fg aria-selected:bg-tick/15 aria-selected:text-tick"
        >
          {label}
        </button>
      ))}
    </ScrollRow>
  );
}

/** Logo koin dengan cadangan huruf awal bila gambar tidak ada. */
export function CoinIcon({ src, symbol, size = 20 }: { src?: string | null; symbol: string; size?: number }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken)
    return (
      <span
        className="grid shrink-0 place-items-center rounded-full bg-raised font-mono font-bold text-fg-dim"
        style={{ width: size, height: size, fontSize: size * 0.42 }}
      >
        {symbol.slice(0, 2).toUpperCase()}
      </span>
    );
  // eslint-disable-next-line @next/next/no-img-element
  return (
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      onError={() => setBroken(true)}
      className="shrink-0 rounded-full bg-raised"
      style={{ width: size, height: size }}
    />
  );
}

/** Persen dengan warna dan panah arah. */
export function Delta({ value, digits = 2, className = "" }: { value: number | null | undefined; digits?: number; className?: string }) {
  if (value == null || !Number.isFinite(value)) return <span className={`text-fg-faint ${className}`}>–</span>;
  const up = value >= 0;
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-semibold tabular-nums ${up ? "bg-up/10 text-up" : "bg-down/10 text-down"} ${className}`}>
      <span className="text-[8px]">{up ? "▲" : "▼"}</span>{Math.abs(value).toFixed(digits)}%
    </span>
  );
}

/** Sparkline kecil berwarna sesuai arah (naik hijau, turun merah) dengan isian gradasi. */
export function MiniSpark({ values, width = 100, height = 32 }: { values: number[] | undefined; width?: number; height?: number }) {
  if (!values || values.length < 2) return <span className="inline-block" style={{ width, height }} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const up = values[values.length - 1] >= values[0];
  const color = up ? "var(--color-up)" : "var(--color-down)";
  const pts = values.map((v, i) => [(i / (values.length - 1)) * width, height - 2 - ((v - min) / span) * (height - 4)]);
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const id = `g${Math.round(values[0] * 1e6) % 100000}${values.length}${up ? "u" : "d"}`;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden className="inline-block align-middle">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.3" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,${height} ${line} ${width},${height}`} fill={`url(#${id})`} />
      <polyline points={line} fill="none" stroke={color} strokeWidth="1.5" />
    </svg>
  );
}

/** Kerangka pemuatan berbentuk baris. */
export function SkeletonRows({ rows = 8 }: { rows?: number }) {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton h-6" style={{ opacity: 1 - i * 0.08 }} />
      ))}
    </div>
  );
}

/** Kartu angka besar untuk baris KPI di atas modul. */
export function Kpi({
  label,
  value,
  sub,
  accent,
  className,
  wrap,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  accent?: string;
  className?: string;
  /** Izinkan nilai teks panjang turun ke baris berikutnya (bukan angka) supaya tidak terpotong. */
  wrap?: boolean;
}) {
  return (
    <div className={`panel min-w-0 px-4 py-4 ${className ?? ""}`}>
      <p className="text-[12.5px] font-medium leading-snug text-fg-dim">{label}</p>
      <p className={`mt-1.5 font-mono font-semibold tracking-tight tabular-nums ${wrap ? "break-words text-[clamp(17px,1.4vw,21px)] leading-tight" : "whitespace-nowrap text-[clamp(19px,1.6vw,24px)] leading-none"} ${accent ?? ""}`}>{value}</p>
      {sub != null && <div className="mt-2 text-[12px] leading-snug text-fg-dim">{sub}</div>}
    </div>
  );
}


/** Kepala halaman seragam: judul, satu kalimat tujuan, dan lipatan cara membaca. */
export function PageIntro({ title, what, read }: { title: string; what: string; read?: string }) {
  return (
    <header className="rounded-2xl border border-line bg-gradient-to-br from-surface via-surface to-tick/10 px-5 py-4">
      <h1 className="text-[17px] font-semibold">{title}</h1>
      <p className="mt-1 max-w-3xl text-[12.5px] leading-relaxed text-fg-dim">{what}</p>
      {read && <details className="mt-2"><summary className="cursor-pointer text-[12px] text-tick hover:underline">Cara membaca</summary><p className="mt-1.5 max-w-3xl text-[12.5px] leading-relaxed text-fg-dim">{read}</p></details>}
    </header>
  );
}
