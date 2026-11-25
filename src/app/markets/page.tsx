"use client";

import { useMemo, useState } from "react";
import { ChartPanel } from "@/components/ChartPanel";
import { DataTable, Notice, Panel, Pills, freshness, useApi, type Column } from "@/components/ui";
import { pct, price, tone, usd } from "@/lib/format";
import { useTerminal } from "@/lib/store";
import type { MarketRow, MarketsData } from "@/lib/types";

type Screen = "all" | "up" | "down" | "volatile" | "turnover" | "watch";

const SCREENS: [Screen, string][] = [
  ["all", "Semua"],
  ["watch", "Watchlist"],
  ["up", "Naik > 5%"],
  ["down", "Turun > 5%"],
  ["volatile", "Volatil"],
  ["turnover", "Volume tinggi"],
];

const change = (get: (r: MarketRow) => number | null, key: string, label: string): Column<MarketRow> => ({
  key,
  label,
  align: "right",
  value: get,
  render: (r) => <span className={tone(get(r))}>{pct(get(r))}</span>,
});

/** Screener 200 kripto teratas. Klik baris untuk menjadikannya ticker aktif; chart di kanan ikut berganti. */
export default function MarketsPage() {
  const { state, asset, run } = useTerminal();
  const { data, error } = useApi<MarketsData>("/api/markets", 90_000);
  const [screen, setScreen] = useState<Screen>("all");
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const turnover = (r: MarketRow) => (r.volume && r.mcap ? r.volume / r.mcap : 0);
    return (data?.coins ?? []).filter((r) => {
      if (q && !r.symbol.toLowerCase().includes(q) && !r.name.toLowerCase().includes(q)) return false;
      const ch = r.ch24h ?? 0;
      if (screen === "up") return ch > 5;
      if (screen === "down") return ch < -5;
      if (screen === "volatile") return Math.abs(ch) > 8 || Math.abs(r.ch1h ?? 0) > 2;
      if (screen === "turnover") return turnover(r) > 0.15;
      if (screen === "watch") return state.pinned.includes(r.symbol.toUpperCase());
      return true;
    });
  }, [data, query, screen, state.pinned]);

  const columns: Column<MarketRow>[] = [
    { key: "rank", label: "#", align: "right", value: (r) => r.rank, className: "text-fg-dim" },
    {
      key: "symbol",
      label: "Aset",
      value: (r) => r.symbol,
      render: (r) => (
        <>
          <span className={`font-mono text-[11.5px] font-semibold ${r.symbol.toUpperCase() === asset.symbol ? "text-tick" : ""}`}>
            {r.symbol.toUpperCase()}
          </span>{" "}
          <span className="text-fg-dim">{r.name}</span>
        </>
      ),
    },
    { key: "price", label: "Harga", align: "right", value: (r) => r.price, render: (r) => price(r.price) },
    change((r) => r.ch1h, "ch1h", "1j"),
    change((r) => r.ch24h, "ch24h", "24j"),
    change((r) => r.ch7d, "ch7d", "7h"),
    { key: "volume", label: "Volume 24j", align: "right", value: (r) => r.volume, render: (r) => usd(r.volume) },
    { key: "mcap", label: "Market cap", align: "right", value: (r) => r.mcap, render: (r) => usd(r.mcap) },
    {
      key: "turnover",
      label: "Vol/Mcap",
      align: "right",
      value: (r) => (r.volume && r.mcap ? r.volume / r.mcap : null),
      render: (r) => (r.volume && r.mcap ? `${((r.volume / r.mcap) * 100).toFixed(1)}%` : "–"),
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-1.5 p-1.5 lg:h-full lg:grid-cols-[minmax(0,1fr)_minmax(0,40%)]">
      <Panel title="Screener kripto" meta={`${rows.length} aset, ${freshness(data, error)}`} className="h-[75dvh] lg:h-auto">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-2 py-1.5">
          <Pills options={SCREENS} value={screen} onChange={setScreen} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Saring aset"
            placeholder="Saring simbol atau nama"
            className="ml-auto h-5 w-40 min-w-0 rounded bg-raised px-1.5 text-[11px] outline-none placeholder:text-fg-dim"
          />
        </div>
        {error && !data ? (
          <Notice error>CoinGecko gagal dimuat: {error}</Notice>
        ) : !data ? (
          <Notice>Mengambil 200 aset teratas dari CoinGecko.</Notice>
        ) : (
          <DataTable
            rows={rows}
            columns={columns}
            rowKey={(r) => r.id}
            onSelect={(r) => run({ type: "setTicker", symbol: r.symbol })}
            empty={screen === "watch" ? "Belum ada kripto di watchlist yang masuk 200 teratas." : undefined}
          />
        )}
      </Panel>
      <ChartPanel className="h-[70dvh] lg:h-auto" />
    </div>
  );
}
