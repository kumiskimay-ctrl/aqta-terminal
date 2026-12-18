"use client";

import { useMemo, useState } from "react";
import type { CategoriesData, CategoryRow } from "@/app/api/categories/route";
import { Treemap } from "@/components/Treemap";
import { DataTable, Delta, Notice, Panel, Pills, SkeletonRows, freshness, useApi, type Column } from "@/components/ui";
import { pct, usd } from "@/lib/format";

/** Semua sektor kripto: tabel dan heatmap market cap per sektor. */
export function Categories() {
  const { data, error } = useApi<CategoriesData>("/api/categories", 180_000);
  const [view, setView] = useState<"heatmap" | "table">("heatmap");
  const [query, setQuery] = useState("");
  const rows = useMemo(() => (data?.rows ?? []).filter((r) => r.name.toLowerCase().includes(query.toLowerCase())), [data, query]);

  const columns: Column<CategoryRow>[] = [
    {
      key: "name",
      label: "Sektor",
      value: (r) => r.name,
      render: (r) => (
        <span className="flex items-center gap-2">
          <span className="font-medium">{r.name}</span>
          <span className="flex -space-x-1.5">
            {r.top.slice(0, 3).map((src) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={src} src={src} alt="" className="h-4 w-4 rounded-full ring-2 ring-panel" />
            ))}
          </span>
        </span>
      ),
    },
    { key: "mcap", label: "Market cap", align: "right", value: (r) => r.mcap, render: (r) => usd(r.mcap) },
    { key: "ch24h", label: "24j", align: "right", value: (r) => r.ch24h, render: (r) => <Delta value={r.ch24h} /> },
    { key: "volume", label: "Volume 24j", align: "right", value: (r) => r.volume, render: (r) => usd(r.volume) },
  ];

  return (
    <Panel title="Sektor kripto" meta={`${data?.rows.length ?? 0} sektor · ${freshness(data, error)}`} className="min-h-[70dvh] flex-1">
      <div className="flex flex-col gap-2 border-b border-line/70 px-3 py-2.5 md:flex-row md:items-center">
        <Pills
          options={[
            ["heatmap", "Heatmap"],
            ["table", "Tabel"],
          ]}
          value={view}
          onChange={setView}
        />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari sektor (AI, RWA, meme, L2)…" className="input h-8 md:ml-auto md:w-72" />
      </div>
      {error && !data ? (
        <Notice error>{error}</Notice>
      ) : !data ? (
        <SkeletonRows />
      ) : view === "table" ? (
        <DataTable rows={rows} columns={columns} rowKey={(r) => r.id} initialSort={{ key: "mcap", dir: -1 }} />
      ) : (
        <div className="p-2">
          {/* Sektor raksasa (Smart Contract Platform, Layer 1) menelan semuanya; tampilkan akar kuadrat agar yang kecil tetap terlihat. */}
          <Treemap
            items={rows.slice(0, 120).map((r) => ({ id: r.id, weight: Math.sqrt(r.mcap ?? 0), change: r.ch24h, label: r.name, sub: usd(r.mcap) }))}
            range={8}
            format={(n) => pct(n)}
            className="h-[65dvh] min-h-[420px] rounded-xl"
          />
          <p className="mt-2 text-center text-[11px] text-fg-faint">Luas kotak = akar kuadrat market cap, agar sektor kecil tetap terbaca.</p>
        </div>
      )}
    </Panel>
  );
}
