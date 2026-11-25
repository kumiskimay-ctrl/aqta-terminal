"use client";

import { useMemo, useState } from "react";
import { CoinIcon, Delta, Notice, Panel, Pills, SkeletonRows, useApi } from "@/components/ui";
import { price, usd } from "@/lib/format";
import type { MarketRow, MarketsData } from "@/lib/types";
import { useCoinNav } from "./useCoinNav";

type Period = "ch1h" | "ch24h" | "ch7d" | "ch30d";

function List({ title, rows, period, tone }: { title: string; rows: MarketRow[]; period: Period; tone: "up" | "down" }) {
  const open = useCoinNav();
  return (
    <Panel title={title} meta={`${rows.length} koin`} className="min-w-0">
      <ul className="divide-y divide-line/50">
        {rows.map((r, i) => (
          <li key={r.id}>
            <button type="button" onClick={() => open(r)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-raised/60">
              <span className="w-5 text-right font-mono text-[11px] text-fg-faint">{i + 1}</span>
              <CoinIcon src={r.image} symbol={r.symbol} size={24} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{r.name}</span>
                <span className="block font-mono text-[11px] uppercase text-fg-dim">
                  {r.symbol} · vol {usd(r.volume)}
                </span>
              </span>
              <span className="text-right">
                <span className="block font-mono">${price(r.price)}</span>
                <Delta value={r[period] as number | null} className={`text-[12px] ${tone === "up" ? "" : ""}`} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** Gainers & losers dari 300 teratas, dengan batas volume minimum agar tidak terisi koin tipis. */
export function Movers() {
  const { data, error } = useApi<MarketsData>("/api/markets", 90_000);
  const [period, setPeriod] = useState<Period>("ch24h");
  const [minVol, setMinVol] = useState("1000000");

  const [gainers, losers] = useMemo(() => {
    const pool = (data?.coins ?? []).filter((c) => (c.volume ?? 0) >= Number(minVol) && c[period] != null);
    const sorted = [...pool].sort((a, b) => (b[period] as number) - (a[period] as number));
    return [sorted.slice(0, 20), sorted.slice(-20).reverse()];
  }, [data, period, minVol]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        <Pills
          options={[
            ["ch1h", "1 jam"],
            ["ch24h", "24 jam"],
            ["ch7d", "7 hari"],
            ["ch30d", "30 hari"],
          ]}
          value={period}
          onChange={setPeriod}
        />
        <Pills
          options={[
            ["0", "Semua volume"],
            ["1000000", "Vol > $1M"],
            ["10000000", "Vol > $10M"],
            ["50000000", "Vol > $50M"],
          ]}
          value={minVol}
          onChange={setMinVol}
        />
      </div>
      {error && !data ? (
        <Notice error>{error}</Notice>
      ) : !data ? (
        <SkeletonRows />
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <List title="Top gainers" rows={gainers} period={period} tone="up" />
          <List title="Top losers" rows={losers} period={period} tone="down" />
        </div>
      )}
    </div>
  );
}
