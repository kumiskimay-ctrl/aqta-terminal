"use client";

import type { TrendingData } from "@/app/api/trending/route";
import { CoinIcon, Delta, Notice, Panel, SkeletonRows, freshness, useApi } from "@/components/ui";
import { price } from "@/lib/format";
import { useCoinNav } from "./useCoinNav";

/** Koin dan sektor yang paling banyak dicari dalam 24 jam terakhir. */
export function Trending() {
  const { data, error } = useApi<TrendingData>("/api/trending", 300_000);
  const open = useCoinNav();
  if (error && !data) return <Notice error>{error}</Notice>;
  if (!data) return <SkeletonRows />;
  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Panel title="Koin trending" meta={`pencarian terbanyak 24 jam · ${freshness(data, error)}`}>
        <div className="grid gap-2 p-3 [grid-template-columns:repeat(auto-fill,minmax(300px,1fr))]">
          {data.coins.map((c, i) => (
            <button
              key={c.id}
              type="button"
              onClick={() => open(c)}
              className="grid grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-2xl bg-gradient-to-br from-raised/70 to-raised/20 p-4 text-left transition hover:from-raised hover:to-raised/40"
            >
              <span className="grid size-6 place-items-center rounded-full bg-tick/15 text-[11px] font-semibold text-tick">{i + 1}</span>
              <CoinIcon src={c.thumb} symbol={c.symbol} size={32} />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{c.name}</span>
                <span className="block truncate whitespace-nowrap font-mono text-[11px] text-fg-dim">
                  {c.symbol.toUpperCase()} · rank {c.rank ?? "–"}
                </span>
              </span>
              <span className="text-right whitespace-nowrap">
                <span className="block font-mono">{c.price != null ? `$${price(c.price)}` : "–"}</span>
                <Delta value={c.ch24h} className="text-[12px]" />
              </span>
              <span className="col-span-2 col-start-3 flex min-w-0 items-center justify-between gap-3">
                <span className="min-w-0 truncate text-[11px] text-fg-faint">Mcap {c.mcap ?? "–"}</span>
                {c.sparkline && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.sparkline} alt="" className="h-8 w-24 shrink-0 opacity-80" />
                )}
              </span>
            </button>
          ))}
        </div>
      </Panel>
      <Panel title="Sektor trending" meta="CoinGecko">
        <ul className="flex flex-col gap-1 p-2">
          {data.categories.map((k) => (
            <li key={k.id} className="flex items-center justify-between gap-3 rounded-xl px-3 py-3 hover:bg-raised/50">
              <span className="min-w-0">
                <span className="block truncate font-medium">{k.name}</span>
                <span className="block text-[11px] text-fg-dim">{k.coins ?? "–"} koin</span>
              </span>
              <span className="shrink-0 whitespace-nowrap text-right text-[12px]">
                <Delta value={k.ch24h ?? k.ch1h} /> <span className="text-fg-faint">{k.ch24h != null ? "24j" : "1j"}</span>
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
