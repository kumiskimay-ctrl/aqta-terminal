"use client";

import { useMemo, useState } from "react";
import { CoinIcon, Delta, Notice, Panel, Pills, SkeletonRows, useApi } from "@/components/ui";
import { price, usd } from "@/lib/format";
import type { MarketRow, MarketsData } from "@/lib/types";
import { useCoinNav } from "./useCoinNav";

type Period = "ch1h" | "ch24h" | "ch7d" | "ch30d";

function List({ title, rows, period, tone }: { title: string; rows: MarketRow[]; period: Period; tone: "up" | "down" }) {
  const open = useCoinNav();
  const max = Math.max(1, ...rows.map((r) => Math.abs((r[period] as number) ?? 0)));
  const bar = tone === "up" ? "bg-up/70" : "bg-down/70";
  return (
    <Panel title={title} meta={`${rows.length} koin`} className="min-w-0">
      <ul className="flex flex-col gap-1 p-2">
        {rows.map((r, i) => {
          const v = (r[period] as number | null) ?? 0;
          return (
            <li key={r.id}>
              <button type="button" onClick={() => open(r)} className="group grid w-full grid-cols-[1.6rem_auto_minmax(0,1fr)_auto] items-center gap-x-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-raised/60">
                <span className={`grid size-6 place-items-center rounded-full text-[11px] font-semibold ${i < 3 ? (tone === "up" ? "bg-up/15 text-up" : "bg-down/15 text-down") : "bg-raised text-fg-faint"}`}>{i + 1}</span>
                <CoinIcon src={r.image} symbol={r.symbol} size={30} />
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-semibold">{r.name}</span>
                  <span className="mt-1 block h-1 overflow-hidden rounded-full bg-raised">
                    <span className={`block h-full rounded-full ${bar}`} style={{ width: `${Math.max(4, (Math.abs(v) / max) * 100)}%` }} />
                  </span>
                  <span className="mt-1 block text-[11.5px] text-fg-dim">
                    {r.symbol.toUpperCase()} · volume {usd(r.volume)}
                  </span>
                </span>
                <span className="text-right">
                  <Delta value={r[period] as number | null} className="text-[13px]" />
                  <span className="mt-1 block font-mono text-[12px] text-fg-dim">${price(r.price)}</span>
                </span>
              </button>
            </li>
          );
        })}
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
