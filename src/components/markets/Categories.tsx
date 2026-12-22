"use client";

import { useMemo, useState } from "react";
import type { CategoriesData, CategoryRow } from "@/app/api/categories/route";
import { Treemap, heatColor } from "@/components/Treemap";
import { DataTable, Delta, Notice, Panel, Pills, SkeletonRows, freshness, useApi, type Column } from "@/components/ui";
import { pct, tone, usd } from "@/lib/format";
import { buildGroups, cleanRows, groupOf } from "@/lib/sectorGroups";

type View = "group" | "bubble" | "heatmap" | "table";
const short = (n: string) => n.replace(/\s*\(.*?\)/g, "");

/** Sektor kripto: ratusan kategori digabung ke beberapa kelompok, dengan empat cara melihat. */
export function Categories() {
  const { data, error } = useApi<CategoriesData>("/api/categories", 180_000);
  const [view, setView] = useState<View>("group");
  const [query, setQuery] = useState("");

  const { rows: clean, dropped } = useMemo(() => cleanRows(data?.rows ?? []), [data]);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? clean.filter((r) => r.name.toLowerCase().includes(q) || groupOf(r.name).toLowerCase().includes(q)) : clean;
  }, [clean, query]);
  const groups = useMemo(() => buildGroups(rows), [rows]);

  const movers = useMemo(() => {
    const big = clean.filter((r) => r.ch24h != null && (r.mcap ?? 0) > 5e7).sort((a, b) => (b.ch24h ?? 0) - (a.ch24h ?? 0));
    const up = clean.filter((r) => (r.ch24h ?? 0) > 0.05).length;
    const down = clean.filter((r) => (r.ch24h ?? 0) < -0.05).length;
    return { top: big.slice(0, 3), bottom: big.slice(-3).reverse(), up, down, flat: clean.length - up - down };
  }, [clean]);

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
    { key: "group", label: "Kelompok", value: (r) => groupOf(r.name), hideMobile: true },
    { key: "mcap", label: "Market cap", align: "right", value: (r) => r.mcap, render: (r) => usd(r.mcap) },
    { key: "ch24h", label: "24j", align: "right", value: (r) => r.ch24h, render: (r) => <Delta value={r.ch24h} /> },
    { key: "volume", label: "Volume 24j", align: "right", value: (r) => r.volume, render: (r) => usd(r.volume), hideMobile: true },
  ];

  const maxLog = Math.log10(Math.max(...rows.map((r) => r.mcap ?? 1), 10));

  return (
    <Panel title="Sektor kripto" meta={`${clean.length} sektor · ${groups.length} kelompok · ${freshness(data, error)}`} className="min-h-[70dvh] flex-1">
      <div className="flex flex-col gap-2 border-b border-line/70 px-3 py-2.5 md:flex-row md:items-center">
        <Pills
          options={[
            ["group", "Kelompok"],
            ["bubble", "Gelembung"],
            ["heatmap", "Heatmap"],
            ["table", "Tabel"],
          ]}
          value={view}
          onChange={setView}
        />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari sektor atau kelompok (AI, RWA, meme, L2)…" className="input md:ml-auto md:w-80" />
      </div>

      {error && !data ? (
        <Notice error>{error}</Notice>
      ) : !data ? (
        <SkeletonRows />
      ) : (
        <div className="flex flex-col gap-3 p-3">
          {!query && (
            <div className="grid gap-2 md:grid-cols-3">
              <div className="rounded-2xl border border-line bg-raised/40 p-4">
                <p className="text-[11px] text-fg-dim">Arah pasar</p>
                <p className="mt-1 text-lg font-semibold">
                  <span className="text-up">{movers.up} naik</span>, <span className="text-down">{movers.down} turun</span>
                </p>
                <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-line">
                  <i className="bg-up" style={{ width: `${(movers.up / Math.max(clean.length, 1)) * 100}%` }} />
                  <i className="bg-fg-faint/40" style={{ width: `${(movers.flat / Math.max(clean.length, 1)) * 100}%` }} />
                  <i className="bg-down" style={{ width: `${(movers.down / Math.max(clean.length, 1)) * 100}%` }} />
                </div>
              </div>
              {([["Penguat teratas", movers.top], ["Pelemah teratas", movers.bottom]] as const).map(([title, list]) => (
                <div key={title} className="rounded-2xl border border-line bg-raised/40 p-4">
                  <p className="text-[11px] text-fg-dim">{title}</p>
                  {list.map((r) => (
                    <p key={r.id} className="mt-1 flex justify-between gap-3 text-[13px]">
                      <span className="truncate">{short(r.name)}</span>
                      <Delta value={r.ch24h} />
                    </p>
                  ))}
                </div>
              ))}
            </div>
          )}

          {rows.length === 0 ? (
            <p className="py-10 text-center text-sm text-fg-dim">Tidak ada sektor untuk “{query}”. Coba kata kunci lain.</p>
          ) : view === "group" ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {groups.map((g) => (
                <details key={g.name} open={!!query} className="group rounded-2xl border border-line bg-raised/30 p-4 transition open:bg-raised/50 hover:border-line-strong">
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block text-[15px] font-semibold">{g.name}</span>
                      <span className="mt-1 block text-[12px] leading-snug text-fg-dim">{g.rows.length} sektor. Terbesar: {short(g.lead.name)} ({usd(g.lead.mcap)})</span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold ${(g.change ?? 0) >= 0 ? "bg-up/15" : "bg-down/15"}`}><Delta value={g.change} /></span>
                  </summary>
                  <ul className="mt-3 space-y-2.5 border-t border-line/60 pt-3">
                    {g.rows.slice(0, 30).map((r) => (
                      <li key={r.id}>
                        <div className="flex items-center justify-between gap-3 text-[13px]">
                          <span className="truncate">{r.name}</span>
                          <span className="flex shrink-0 items-center gap-3 text-[12px] tabular-nums">
                            <span className="text-fg-dim">{usd(r.mcap)}</span>
                            <Delta value={r.ch24h} className="w-20 text-right" />
                          </span>
                        </div>
                        <div className="mt-1 h-1 rounded-full bg-line/70">
                          <div className="h-full rounded-full" style={{ width: `${(Math.log10(r.mcap ?? 1) / maxLog) * 100}%`, background: heatColor(r.ch24h) }} />
                        </div>
                      </li>
                    ))}
                    {g.rows.length > 30 && <li className="text-[11.5px] text-fg-faint">+{g.rows.length - 30} sektor lain, lihat di tab Tabel.</li>}
                  </ul>
                </details>
              ))}
            </div>
          ) : view === "bubble" ? (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-2 text-[11.5px] text-fg-dim">
                <span>Ukuran gelembung = market cap sektor. Warna = perubahan 24 jam.</span>
                <span className="flex items-center gap-2"><span>turun</span><span className="h-2 w-28 rounded-full" style={{ background: `linear-gradient(90deg, ${heatColor(-5)}, ${heatColor(0)}, ${heatColor(5)})` }} /><span>naik</span></span>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 py-2">
                {(() => {
                  const list = rows.slice(0, 48);
                  const top = Math.sqrt(list[0]?.mcap ?? 1);
                  return list.map((r) => {
                    const size = Math.round(88 + Math.sqrt(Math.sqrt(r.mcap ?? 0) / top) * 104);
                    const fs = size > 150 ? 14 : size > 115 ? 12.5 : 11;
                    return (
                      <div
                        key={r.id}
                        title={`${r.name} · ${usd(r.mcap)} · ${pct(r.ch24h)}`}
                        className="flex cursor-default flex-col items-center justify-center gap-0.5 rounded-full border px-2.5 text-center transition duration-200 hover:z-10 hover:scale-[1.06] hover:shadow-xl"
                        style={{ width: size, height: size, background: `radial-gradient(circle at 30% 25%, color-mix(in srgb, ${heatColor(r.ch24h)} 42%, transparent), color-mix(in srgb, ${heatColor(r.ch24h)} 20%, transparent))`, borderColor: `color-mix(in srgb, ${heatColor(r.ch24h)} 70%, transparent)` }}
                      >
                        <span className="line-clamp-2 break-words font-semibold leading-[1.15] text-fg" style={{ fontSize: fs }}>{short(r.name)}</span>
                        <span className={`font-semibold tabular-nums ${tone(r.ch24h)}`} style={{ fontSize: fs + 1 }}>{pct(r.ch24h, 1)}</span>
                        {size > 125 && <span className="text-[10.5px] tabular-nums text-fg-dim">{usd(r.mcap)}</span>}
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          ) : view === "heatmap" ? (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-2 text-[11.5px] text-fg-dim"><span>Luas kotak = market cap sektor. Warna = perubahan 24 jam.</span><span className="flex items-center gap-2"><span>turun</span><span className="h-2 w-28 rounded-full" style={{ background: `linear-gradient(90deg, ${heatColor(-5)}, ${heatColor(0)}, ${heatColor(5)})` }} /><span>naik</span></span></div>
              <Treemap
                items={rows.slice(0, 40).map((r) => ({ id: r.id, weight: Math.sqrt(r.mcap ?? 0), value: r.mcap ?? 0, change: r.ch24h, label: short(r.name), sub: usd(r.mcap) }))}
                range={5}
                groupSmall={0.012}
                format={(n) => pct(n)}
                className="h-[62dvh] min-h-[420px] rounded-2xl"
              />
              <p className="mt-2 text-center text-[11.5px] text-fg-faint">40 sektor teratas, sisanya digabung. Luas memakai akar kuadrat market cap agar sektor kecil tetap terlihat. Warna paling pekat di ±5%.</p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-line"><DataTable rows={rows} columns={columns} rowKey={(r) => r.id} initialSort={{ key: "mcap", dir: -1 }} /></div>
          )}

          {!query && dropped > 0 && <p className="text-[11px] text-fg-faint">{dropped} sektor kembar atau kosong disembunyikan agar market cap tidak terhitung dua kali.</p>}
        </div>
      )}
    </Panel>
  );
}
