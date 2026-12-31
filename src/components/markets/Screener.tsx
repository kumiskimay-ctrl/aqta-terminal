"use client";

import { useMemo, useState } from "react";
import { CoinIcon, DataTable, Delta, MiniSpark, Notice, Panel, Pills, SkeletonRows, freshness, useApi, type Column } from "@/components/ui";
import { price, usd } from "@/lib/format";
import { useTerminal } from "@/lib/store";
import type { MarketRow, MarketsData } from "@/lib/types";
import { useCoinNav } from "./useCoinNav";

type Screen = "all" | "watch" | "up" | "down" | "volatile" | "turnover" | "nearAth" | "lowFloat" | "noStable";

const SCREENS: [Screen, string][] = [
  ["all", "Semua"],
  ["watch", "Watchlist"],
  ["noStable", "Tanpa stablecoin"],
  ["up", "Naik > 5%"],
  ["down", "Turun > 5%"],
  ["volatile", "Volatil"],
  ["turnover", "Volume tinggi"],
  ["nearAth", "Dekat ATH"],
  ["lowFloat", "Float rendah"],
];

const STABLE = /^(usdt|usdc|dai|usde|usds|fdusd|pyusd|usd1|tusd|usdd|frax|gusd|usdp|rlusd|usdtb|bfusd|susds|susde|eurc|xaut|paxg)$/i;

const pctCol = (key: string, label: string, get: (r: MarketRow) => number | null | undefined): Column<MarketRow> => ({
  key,
  label,
  align: "right",
  value: (r) => get(r) ?? null,
  render: (r) => <Delta value={get(r)} digits={2} />,
});

export function Screener() {
  const { state } = useTerminal();
  const open = useCoinNav();
  const { data, error } = useApi<MarketsData>("/api/markets", 90_000);
  const [screen, setScreen] = useState<Screen>("all");
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.coins ?? []).filter((r) => {
      if (q && !r.symbol.toLowerCase().includes(q) && !r.name.toLowerCase().includes(q)) return false;
      const ch = r.ch24h ?? 0;
      switch (screen) {
        case "up":
          return ch > 5;
        case "down":
          return ch < -5;
        case "volatile":
          return Math.abs(ch) > 8 || Math.abs(r.ch1h ?? 0) > 2;
        case "turnover":
          return !!r.volume && !!r.mcap && r.volume / r.mcap > 0.15;
        case "watch":
          return state.pinned.includes(r.symbol.toUpperCase());
        case "nearAth":
          return (r.athChange ?? -100) > -15;
        case "lowFloat":
          return !!r.mcap && !!r.fdv && r.mcap / r.fdv < 0.4;
        case "noStable":
          return !STABLE.test(r.symbol);
        default:
          return true;
      }
    });
  }, [data, query, screen, state.pinned]);

  const columns: Column<MarketRow>[] = [
    { key: "rank", label: "#", align: "right", value: (r) => r.rank, className: "text-fg-faint w-10", hideMobile: true },
    {
      key: "name",
      label: "Aset",
      sticky: true,
      value: (r) => r.name,
      render: (r) => (
        <span className="flex items-center gap-2.5">
          <CoinIcon src={r.image} symbol={r.symbol} size={22} />
          <span className="min-w-0">
            <span className="block max-w-28 truncate font-medium sm:max-w-48">{r.name}</span>
            <span className="block font-mono text-[10.5px] uppercase text-fg-dim">{r.symbol}</span>
          </span>
        </span>
      ),
    },
    { key: "price", label: "Harga", align: "right", value: (r) => r.price, render: (r) => `$${price(r.price)}` },
    pctCol("ch1h", "1j", (r) => r.ch1h),
    pctCol("ch24h", "24j", (r) => r.ch24h),
    pctCol("ch7d", "7h", (r) => r.ch7d),
    pctCol("ch30d", "30h", (r) => r.ch30d),
    pctCol("ch1y", "1th", (r) => r.ch1y),
    { key: "volume", label: "Volume 24j", align: "right", value: (r) => r.volume, render: (r) => usd(r.volume) },
    { key: "mcap", label: "Market cap", align: "right", value: (r) => r.mcap, render: (r) => usd(r.mcap) },
    { key: "fdv", label: "FDV", align: "right", value: (r) => r.fdv ?? null, render: (r) => usd(r.fdv) },
    {
      key: "float",
      label: "Mcap/FDV",
      align: "right",
      value: (r) => (r.mcap && r.fdv ? r.mcap / r.fdv : null),
      render: (r) => (r.mcap && r.fdv ? `${((r.mcap / r.fdv) * 100).toFixed(0)}%` : "–"),
    },
    pctCol("ath", "Dari ATH", (r) => r.athChange),
    {
      key: "spark",
      label: "7 hari",
      align: "right",
      value: (r) => r.ch7d,
      render: (r) => <MiniSpark values={r.spark} width={96} height={28} />,
    },
  ];

  return (
    <Panel title="Screener kripto" meta={`${rows.length} dari ${data?.coins.length ?? 300} aset · ${freshness(data, error)}`} className="min-h-[70dvh] flex-1">
      <div className="flex flex-col gap-2 border-b border-line/70 px-3 py-2.5 md:flex-row md:items-center">
        <Pills options={SCREENS} value={screen} onChange={setScreen} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Saring aset"
          placeholder="Saring simbol atau nama…"
          className="input h-8 md:ml-auto md:w-56"
        />
      </div>
      {error && !data ? (
        <Notice error>Data pasar belum bisa dimuat. Coba lagi sebentar lagi.</Notice>
      ) : !data ? (
        <SkeletonRows rows={12} />
      ) : (
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(r) => r.id}
          onSelect={open}
          empty={screen === "watch" ? "Belum ada kripto di watchlist yang masuk 300 teratas." : undefined}
        />
      )}
    </Panel>
  );
}
