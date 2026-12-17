"use client";

import {
  AreaSeries,
  BaselineSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  PriceScaleMode,
  createChart,
  type IChartApi,
  type Time,
} from "lightweight-charts";
import { useEffect, useRef } from "react";

export type SeriesSpec = (
  | {
      kind: "line" | "area";
      data: { time: number; value: number; color?: string }[];
      color: string;
      title?: string;
      width?: number;
      dashed?: boolean;
      scale?: string;
      /** Isi area: warna atas (dengan alpha) */
      fill?: string;
      /** Isi area: warna bawah; sama dengan `fill` untuk pita padat */
      bottom?: string;
      /** Sembunyikan label harga terakhir */
      quiet?: boolean;
    }
  | { kind: "histogram"; data: { time: number; value: number; color?: string }[]; color: string; title?: string; scale?: string }
  | { kind: "baseline"; data: { time: number; value: number }[]; base: number; title?: string; scale?: string }
  | {
      kind: "candles";
      data: { time: number; open: number; high: number; low: number; close: number }[];
      title?: string;
    }
) & {
  /** Indeks pane (0 = utama). Pane bawah berbagi sumbu waktu & crosshair. */
  pane?: number;
};

const UP = "#22d39a";

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });

/** Label sumbu: 1.2M, 64,210, 0.0345 */
function formatPrice(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e6) return compact.format(v);
  if (a >= 1000) return v.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (a >= 1) return v.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (a < 1e-15) return "0";
  return v.toPrecision(3);
}
const DOWN = "#ff4f6b";

/**
 * Chart ringan (lightweight-charts dari TradingView, open source).
 * Waktu dalam detik UNIX. `log` memakai skala logaritmik di sumbu kanan.
 */
export function LwChart({
  series,
  log = false,
  className = "h-80",
  percent = false,
  leftScale = false,
  fit = true,
  paneWeights,
}: {
  series: SeriesSpec[];
  log?: boolean;
  className?: string;
  percent?: boolean;
  leftScale?: boolean;
  fit?: boolean;
  /** Proporsi tinggi tiap pane, mis. [3, 1, 1] */
  paneWeights?: number[];
}) {
  const host = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#8fb8a6",
        fontFamily: "var(--font-data), ui-monospace, monospace",
        fontSize: 11,
        attributionLogo: false,
        panes: { separatorColor: "rgba(255,255,255,0.08)", separatorHoverColor: "rgba(255,171,46,0.35)" },
      },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.03)" },
        horzLines: { color: "rgba(255,255,255,0.04)" },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: {
        borderVisible: false,
        mode: log ? PriceScaleMode.Logarithmic : percent ? PriceScaleMode.Percentage : PriceScaleMode.Normal,
      },
      leftPriceScale: { visible: leftScale, borderVisible: false },
      timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false, minBarSpacing: 0.001 },
      localization: { locale: "en-US", priceFormatter: formatPrice },
    });
    chartRef.current = chart;
    return () => {
      chart.remove();
      chartRef.current = null;
    };
  }, [log, percent, leftScale]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const made = series.map((s) => {
      const t = <T extends { time: number }>(rows: T[]) =>
        rows.filter((r) => Number.isFinite(r.time)).map((r) => ({ ...r, time: r.time as Time }));
      switch (s.kind) {
        case "line": {
          const api = chart.addSeries(LineSeries, {
            color: s.color,
            lineWidth: (s.width ?? 2) as 1 | 2 | 3 | 4,
            lineStyle: s.dashed ? LineStyle.Dashed : LineStyle.Solid,
            title: s.title ?? "",
            priceScaleId: s.scale ?? "right",
            priceLineVisible: false,
            lastValueVisible: !!s.title,
          }, s.pane ?? 0);
          api.setData(t(s.data));
          return api;
        }
        case "area": {
          const api = chart.addSeries(AreaSeries, {
            lineColor: s.color,
            topColor: s.fill ?? `${s.color}55`,
            bottomColor: s.bottom ?? `${s.color}00`,
            lineWidth: (s.width ?? 2) as 1 | 2 | 3 | 4,
            title: s.title ?? "",
            priceScaleId: s.scale ?? "right",
            priceLineVisible: false,
            lastValueVisible: !s.quiet,
            crosshairMarkerVisible: !s.quiet,
          }, s.pane ?? 0);
          api.setData(t(s.data));
          return api;
        }
        case "histogram": {
          const api = chart.addSeries(HistogramSeries, {
            color: s.color,
            title: s.title ?? "",
            priceScaleId: s.scale ?? "right",
            priceLineVisible: false,
            lastValueVisible: !!s.title,
          }, s.pane ?? 0);
          api.setData(t(s.data));
          return api;
        }
        case "baseline": {
          const api = chart.addSeries(BaselineSeries, {
            baseValue: { type: "price", price: s.base },
            topLineColor: UP,
            topFillColor1: "rgba(34,211,154,0.28)",
            topFillColor2: "rgba(34,211,154,0.02)",
            bottomLineColor: DOWN,
            bottomFillColor1: "rgba(255,79,107,0.02)",
            bottomFillColor2: "rgba(255,79,107,0.28)",
            title: s.title ?? "",
            priceScaleId: s.scale ?? "right",
            priceLineVisible: false,
          }, s.pane ?? 0);
          api.setData(t(s.data));
          return api;
        }
        case "candles": {
          const api = chart.addSeries(CandlestickSeries, {
            upColor: UP,
            downColor: DOWN,
            borderVisible: false,
            wickUpColor: UP,
            wickDownColor: DOWN,
            title: s.title ?? "",
            // Harga memecoin bisa 0.0000001: format & langkah harga mengikuti besarnya.
            priceFormat: { type: "custom", formatter: formatPrice, minMove: 1e-12 },
          }, s.pane ?? 0);
          api.setData(t(s.data));
          return api;
        }
      }
    });
    // Skala sekunder (mis. volume) menempel di bawah.
    for (const s of series) {
      if ("scale" in s && s.scale && s.scale !== "right" && s.scale !== "left") {
        chart.priceScale(s.scale).applyOptions({ scaleMargins: { top: 0.78, bottom: 0 } });
        // Beri ruang agar harga tidak tertimpa volume.
        if (series.some((x) => x.kind === "candles")) chart.priceScale("right").applyOptions({ scaleMargins: { top: 0.08, bottom: 0.24 } });
      }
    }
    if (paneWeights) chart.panes().forEach((p, i) => p.setStretchFactor(paneWeights[i] ?? 1));
    if (fit) chart.timeScale().fitContent();
    return () => {
      for (const api of made) {
        try {
          chart.removeSeries(api);
        } catch {
          // Chart sudah dihapus.
        }
      }
    };
  }, [series, fit, log, percent, leftScale, paneWeights]);

  return <div ref={host} className={`relative w-full ${className}`} />;
}
