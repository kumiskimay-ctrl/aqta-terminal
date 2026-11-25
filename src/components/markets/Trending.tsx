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
        <div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2 2xl:grid-cols-3">
          {data.coins.map((c, i) => (
            <button
              key={c.id}
              type="button"
              onClick={() => open(c)}
              className="flex items-center gap-3 rounded-xl border border-line bg-raised/40 p-3 text-left transition hover:border-line-strong hover:bg-raised"
            >
              <span className="font-mono text-[11px] text-fg-faint">#{i + 1}</span>
              <CoinIcon src={c.thumb} symbol={c.symbol} size={32} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{c.name}</span>
                <span className="block font-mono text-[11px] text-fg-dim">
                  {c.symbol.toUpperCase()} · rank {c.rank ?? "–"}
                </span>
                <span className="mt-0.5 block text-[11px] text-fg-faint">Mcap {c.mcap ?? "–"}</span>
              </span>
              <span className="text-right">
                <span className="block font-mono">${price(c.price)}</span>
                <Delta value={c.ch24h} className="text-[12px]" />
              </span>
              {c.sparkline && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.sparkline} alt="" className="hidden h-8 w-20 opacity-80 sm:block" />
              )}
            </button>
          ))}
        </div>
      </Panel>
      <Panel title="Sektor trending" meta="CoinGecko">
        <ul className="divide-y divide-line/50">
          {data.categories.map((k) => (
            <li key={k.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="min-w-0">
                <span className="block truncate font-medium">{k.name}</span>
                <span className="text-[11px] text-fg-dim">{k.coins ?? "–"} koin</span>
              </span>
              <span className="text-right text-[12px]">
                <Delta value={k.ch1h} /> <span className="text-fg-faint">1j</span>
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
