"use client";

import { useMemo } from "react";
import { useTerminal } from "@/lib/store";
import { TvWidget } from "./TvWidget";
import { Panel } from "./ui";

/** Konfigurasi Advanced Chart TradingView: semua indikator, alat gambar, rentang tanggal, dan ganti simbol. */
export function advancedConfig(symbol: string, interval = "60", extra: Record<string, unknown> = {}) {
  return {
    autosize: true,
    symbol,
    interval,
    timezone: "Asia/Jakarta",
    theme: "dark",
    style: "1",
    locale: "id",
    backgroundColor: "#12171c",
    gridColor: "rgba(255, 255, 255, 0.04)",
    hide_top_toolbar: false,
    hide_side_toolbar: false,
    hide_legend: false,
    hide_volume: false,
    allow_symbol_change: true,
    withdateranges: true,
    details: false,
    hotlist: false,
    calendar: false,
    save_image: true,
    show_popup_button: true,
    popup_width: "1200",
    popup_height: "750",
    support_host: "https://www.tradingview.com",
    ...extra,
  };
}

/** Chart utama: TradingView Advanced Chart dengan seluruh alatnya, mengikuti ticker aktif. */
export function ChartPanel({ className = "" }: { className?: string }) {
  const { asset } = useTerminal();
  const config = useMemo(() => advancedConfig(asset.tv), [asset.tv]);
  return (
    <Panel title="Chart" meta={asset.tv} className={className}>
      <TvWidget script="embed-widget-advanced-chart" config={config} />
    </Panel>
  );
}
