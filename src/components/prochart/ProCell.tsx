"use client";

import {
  AreaSeries,
  BarSeries,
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
  type ISeriesApi,
  type Logical,
  type SeriesType,
  type Time,
} from "lightweight-charts";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ProResponse } from "@/app/api/derivs/pro/route";
import { useApi } from "@/components/ui";
import { CLICKS, drawAll, drawOne, hitTest, type Drawing, type Mapper, type Pt, type Tool } from "./drawings";
import { bollinger, cumCandles, ema, heikinAshi, macd, rsi, sma, vwap, type Num } from "./indicators";

/* ------------------------------------------------------------------ tipe */

export type ChartType = "candles" | "hollow" | "bars" | "ha" | "line" | "area";
export type IndId =
  | "ma20"
  | "ma50"
  | "ema21"
  | "ema200"
  | "bb"
  | "vwap"
  | "vol"
  | "fcvd"
  | "scvd"
  | "funding"
  | "oi"
  | "delta"
  | "ls"
  | "rsi"
  | "macd";

export interface CellCfg {
  coin: string;
  tf: string;
  prefer: "binance" | "okx";
  type: ChartType;
  inds: IndId[];
  compare: string[];
  log: boolean;
  pct: boolean;
}

export const OVERLAYS: { id: IndId; label: string; color: string }[] = [
  { id: "ma20", label: "MA 20", color: "#ffab2e" },
  { id: "ma50", label: "MA 50", color: "#38d4f5" },
  { id: "ema21", label: "EMA 21", color: "#a78bfa" },
  { id: "ema200", label: "EMA 200", color: "#ff6a3d" },
  { id: "bb", label: "Bollinger Bands 20, 2", color: "#5b8def" },
  { id: "vwap", label: "VWAP harian", color: "#f0d264" },
];
export const PANES: { id: IndId; label: string; desc: string }[] = [
  { id: "vol", label: "Volume", desc: "Volume USD per candle + SMA 9" },
  { id: "fcvd", label: "Futures CVD", desc: "Delta kumulatif taker futures, candle" },
  { id: "scvd", label: "Spot CVD gabungan", desc: "Delta kumulatif taker spot, candle" },
  { id: "funding", label: "Funding tertimbang OI", desc: "Funding 8 jam rata-rata, bobot OI" },
  { id: "oi", label: "Open interest (candle)", desc: "OI gabungan dalam USD" },
  { id: "delta", label: "Delta bid/ask futures", desc: "Taker beli − jual per candle" },
  { id: "ls", label: "Rasio long/short akun", desc: "Akun long ÷ short (OKX)" },
  { id: "rsi", label: "RSI 14", desc: "Relative Strength Index" },
  { id: "macd", label: "MACD 12, 26, 9", desc: "Moving Average Convergence Divergence" },
];
export const DEFAULT_INDS: IndId[] = ["vol", "fcvd", "scvd", "funding", "oi", "delta"];

export const TF_SEC: Record<string, number> = { "1m": 60, "5m": 300, "15m": 900, "30m": 1800, "1H": 3600, "4H": 14400, "1D": 86400, "1W": 604800 };

/** Waktu ditampilkan dalam WIB: geser +7 jam lalu format sebagai UTC. */
const OFF = 7 * 3600;
const UP = "#22d39a";
const DOWN = "#ff4f6b";
const UP_A = "rgba(34,211,154,0.55)";
const DOWN_A = "rgba(255,79,107,0.55)";
const COMPARE_COLORS = ["#38d4f5", "#a78bfa", "#f0d264", "#ff6a3d"];

const compactFmt = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
export function fmtPrice(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e6) return compactFmt.format(v);
  if (a >= 1000) return v.toLocaleString("en-US", { maximumFractionDigits: 1 });
  if (a >= 1) return v.toLocaleString("en-US", { maximumFractionDigits: 3 });
  if (a < 1e-15) return "0";
  return v.toPrecision(4);
}
const fmtCompact = (v: number) => (Math.abs(v) < 1e-9 ? "0" : `${v < 0 ? "-" : ""}${compactFmt.format(Math.abs(v))}`);
const fmtFunding = (v: number) => `${v.toFixed(4)}%`;
const fmtNum = (v: number) => v.toFixed(2);

const DAYS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
function fmtTime(t: number) {
  const d = new Date(t * 1000);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} '${String(d.getUTCFullYear()).slice(2)} ${hh}:${mm}`;
}
function fmtDur(sec: number) {
  const s = Math.abs(sec);
  if (s >= 86400) return `${Math.round((s / 86400) * 10) / 10}h`;
  if (s >= 3600) return `${Math.round((s / 3600) * 10) / 10}j`;
  return `${Math.round(s / 60)}m`;
}

type Ohlc = { time: number; open: number; high: number; low: number; close: number };
type LegendItem = { name: string; color: string; value: (i: number) => string };
type PaneLegend = { id: IndId | "main"; title: string; items: LegendItem[] };

const pick = <T,>(arr: (T | null)[], i: number) => (i >= 0 && i < arr.length ? arr[i] : null);
const show = (v: Num | undefined, f: (n: number) => string) => (v == null ? "–" : f(v));

/* ------------------------------------------------------------------ hitungan */

function useCalc(data: ProResponse | null, cfg: CellCfg) {
  return useMemo(() => {
    if (!data?.bars.length) return null;
    const bars = data.bars;
    const closes = bars.map((b) => b.close);
    const times = bars.map((b) => b.time);
    const price: Ohlc[] = cfg.type === "ha" ? heikinAshi(bars) : bars;
    const fcvd = cumCandles(times, data.futDelta);
    const scvd = cumCandles(times, data.spotDelta);
    const volSma = sma(
      bars.map((b) => b.volume),
      9,
    );
    const over: Record<string, Num[]> = {};
    if (cfg.inds.includes("ma20")) over.ma20 = sma(closes, 20);
    if (cfg.inds.includes("ma50")) over.ma50 = sma(closes, 50);
    if (cfg.inds.includes("ema21")) over.ema21 = ema(closes, 21);
    if (cfg.inds.includes("ema200")) over.ema200 = ema(closes, 200);
    const bb = cfg.inds.includes("bb") ? bollinger(closes) : null;
    const vw = cfg.inds.includes("vwap") ? vwap(bars, OFF) : null;
    const r = cfg.inds.includes("rsi") ? rsi(closes) : null;
    const m = cfg.inds.includes("macd") ? macd(closes) : null;
    return { bars, times, price, fcvd, scvd, volSma, over, bb, vw, r, m };
  }, [data, cfg.type, cfg.inds]);
}

/* ------------------------------------------------------------------ komponen */

export interface CellHandle {
  screenshot: () => void;
}

export function ProCell({
  cfg,
  active,
  onActivate,
  tool,
  setTool,
  color,
  magnet,
  locked,
  hidden,
  clearSig,
  onToggleInd,
  registerShot,
  compact = false,
}: {
  cfg: CellCfg;
  active: boolean;
  onActivate: () => void;
  tool: Tool;
  setTool: (t: Tool) => void;
  color: string;
  magnet: boolean;
  locked: boolean;
  hidden: boolean;
  clearSig: number;
  onToggleInd: (id: IndId) => void;
  registerShot: (fn: (() => void) | null) => void;
  compact?: boolean;
}) {
  const { data, error } = useApi<ProResponse>(`/api/derivs/pro?coin=${encodeURIComponent(cfg.coin)}&tf=${cfg.tf}&prefer=${cfg.prefer}`, 30_000);
  const calc = useCalc(data, cfg);
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainRef = useRef<ISeriesApi<SeriesType> | null>(null);
  const seriesRef = useRef<ISeriesApi<SeriesType>[]>([]);
  const viewKey = useRef("");
  const [hover, setHover] = useState<number | null>(null);
  const [paneTops, setPaneTops] = useState<number[]>([0]);
  const [legends, setLegends] = useState<PaneLegend[]>([]);

  /* ---------- perbandingan simbol */
  const [cmp, setCmp] = useState<Record<string, { time: number; close: number }[]>>({});
  useEffect(() => {
    let alive = true;
    const want = cfg.compare.filter((c) => c !== cfg.coin);
    Promise.all(
      want.map((c) =>
        fetch(`/api/derivs/pro?coin=${encodeURIComponent(c)}&tf=${cfg.tf}&prefer=${cfg.prefer}&only=bars`)
          .then((r) => r.json() as Promise<ProResponse>)
          .then((d) => [c, d.bars?.map((b) => ({ time: b.time, close: b.close })) ?? []] as const)
          .catch(() => [c, []] as const),
      ),
    ).then((rows) => alive && setCmp(Object.fromEntries(rows)));
    return () => {
      alive = false;
    };
  }, [cfg.compare, cfg.coin, cfg.tf, cfg.prefer]);

  /* ---------- buat chart sekali */
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#8b96a8",
        fontFamily: "var(--font-data), ui-monospace, monospace",
        fontSize: 11,
        attributionLogo: false,
        panes: { separatorColor: "rgba(255,255,255,0.09)", separatorHoverColor: "rgba(255,171,46,0.4)", enableResize: true },
      },
      grid: { vertLines: { color: "rgba(255,255,255,0.035)" }, horzLines: { color: "rgba(255,255,255,0.045)" } },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: "rgba(232,237,244,0.35)", labelBackgroundColor: "#2a3441" },
        horzLine: { color: "rgba(232,237,244,0.35)", labelBackgroundColor: "#2a3441" },
      },
      rightPriceScale: { borderVisible: false, minimumWidth: 72 },
      timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false, rightOffset: 8, barSpacing: 7 },
      localization: { locale: "en-US", timeFormatter: (t: Time) => fmtTime(t as number) },
    });
    chartRef.current = chart;
    const onMove = (p: { logical?: number; point?: { x: number; y: number } }) => {
      setHover(p.point && p.logical != null ? Math.round(p.logical) : null);
    };
    chart.subscribeCrosshairMove(onMove);
    return () => {
      chart.unsubscribeCrosshairMove(onMove);
      chart.remove();
      chartRef.current = null;
      mainRef.current = null;
      seriesRef.current = [];
    };
  }, []);

  /* ---------- skala harga */
  useEffect(() => {
    chartRef.current?.priceScale("right").applyOptions({
      mode: cfg.compare.length || cfg.pct ? PriceScaleMode.Percentage : cfg.log ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal,
    });
  }, [cfg.log, cfg.pct, cfg.compare.length]);

  /* ---------- isi seri */
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !calc || !data) return;
    const ts = chart.timeScale();
    const saved = ts.getVisibleLogicalRange();
    for (const s of seriesRef.current) {
      try {
        chart.removeSeries(s);
      } catch {}
    }
    seriesRef.current = [];
    const add = <T extends SeriesType>(s: ISeriesApi<T>) => (seriesRef.current.push(s as unknown as ISeriesApi<SeriesType>), s);
    const T = (t: number) => (t + OFF) as Time;
    const ok = <V,>(rows: (V | null)[]) => rows.filter((r): r is V => r != null);
    const line = (vals: Num[], opt: { color: string; width?: number; dashed?: boolean; pane?: number; title?: string; fmt?: (n: number) => string }) => {
      const s = add(
        chart.addSeries(
          LineSeries,
          {
            color: opt.color,
            lineWidth: (opt.width ?? 1) as 1,
            lineStyle: opt.dashed ? LineStyle.Dashed : LineStyle.Solid,
            priceLineVisible: false,
            lastValueVisible: !!opt.title,
            crosshairMarkerVisible: false,
            title: opt.title ?? "",
            ...(opt.fmt ? { priceFormat: { type: "custom" as const, formatter: opt.fmt, minMove: 1e-12 } } : {}),
          },
          opt.pane ?? 0,
        ),
      );
      s.setData(ok(vals.map((v, i) => (v == null ? null : { time: T(calc.times[i]), value: v }))));
      return s;
    };
    const candleOpts = {
      upColor: UP,
      downColor: DOWN,
      borderVisible: false,
      wickUpColor: UP,
      wickDownColor: DOWN,
      priceLineVisible: false,
    };

    // Harga utama
    const priceFormat = { type: "custom" as const, formatter: fmtPrice, minMove: 1e-12 };
    let main: ISeriesApi<SeriesType>;
    const ohlc = calc.price.map((b) => ({ time: T(b.time), open: b.open, high: b.high, low: b.low, close: b.close }));
    if (cfg.type === "line" || cfg.type === "area") {
      const vals = calc.bars.map((b) => ({ time: T(b.time), value: b.close }));
      main =
        cfg.type === "line"
          ? chart.addSeries(LineSeries, { color: "#ffab2e", lineWidth: 2, priceFormat })
          : chart.addSeries(AreaSeries, { lineColor: "#ffab2e", topColor: "rgba(255,171,46,0.3)", bottomColor: "rgba(255,171,46,0)", lineWidth: 2, priceFormat });
      main.setData(vals);
    } else if (cfg.type === "bars") {
      main = chart.addSeries(BarSeries, { upColor: UP, downColor: DOWN, thinBars: false, priceFormat });
      main.setData(ohlc);
    } else {
      main = chart.addSeries(CandlestickSeries, {
        ...candleOpts,
        priceLineVisible: true,
        ...(cfg.type === "hollow" ? { upColor: "rgba(0,0,0,0)", borderVisible: true, borderUpColor: UP, borderDownColor: DOWN } : {}),
        priceFormat,
      });
      main.setData(ohlc);
    }
    add(main);
    mainRef.current = main;

    const lg: PaneLegend[] = [];
    const mainItems: LegendItem[] = [];
    for (const o of OVERLAYS) {
      const vals = calc.over[o.id];
      if (!vals) continue;
      line(vals, { color: o.color, width: 1 });
      mainItems.push({ name: o.label, color: o.color, value: (i) => show(pick(vals, i), fmtPrice) });
    }
    if (calc.bb) {
      const c = "#5b8def";
      line(calc.bb.up, { color: c });
      line(calc.bb.mid, { color: c, dashed: true });
      line(calc.bb.lo, { color: c });
      const bb = calc.bb;
      mainItems.push({ name: "BB 20, 2", color: c, value: (i) => `${show(pick(bb.up, i), fmtPrice)} / ${show(pick(bb.lo, i), fmtPrice)}` });
    }
    if (calc.vw) {
      const vw = calc.vw;
      line(vw, { color: "#f0d264", width: 2 });
      mainItems.push({ name: "VWAP", color: "#f0d264", value: (i) => show(pick(vw, i), fmtPrice) });
    }
    cfg.compare.forEach((c, k) => {
      const rows = cmp[c];
      if (!rows?.length) return;
      const col = COMPARE_COLORS[k % COMPARE_COLORS.length];
      const byT = new Map(rows.map((r) => [r.time, r.close]));
      const vals = calc.times.map((t) => byT.get(t) ?? null);
      line(vals, { color: col, width: 2, title: c });
      mainItems.push({ name: c, color: col, value: (i) => show(pick(vals, i), fmtPrice) });
    });
    lg.push({ id: "main", title: "", items: mainItems });

    // Pane bawah
    let pane = 0;
    const src = (k: keyof ProResponse["sources"]) => (data.sources[k].length ? ` · ${data.sources[k].join(" + ")}` : "");
    for (const p of PANES) {
      if (!cfg.inds.includes(p.id)) continue;
      const items: LegendItem[] = [];
      let title = p.label;
      const next = pane + 1;
      switch (p.id) {
        case "vol": {
          const s = add(chart.addSeries(HistogramSeries, { priceLineVisible: false, priceFormat: { type: "custom", formatter: fmtCompact, minMove: 1e-9 } }, next));
          s.setData(calc.bars.map((b) => ({ time: T(b.time), value: b.volume, color: b.close >= b.open ? UP_A : DOWN_A })));
          line(calc.volSma, { color: "#ffab2e", pane: next, fmt: fmtCompact });
          const bars = calc.bars;
          const vs = calc.volSma;
          title = `Volume${data.exchange ? ` · ${data.exchange}` : ""}`;
          items.push({ name: "Vol", color: "#8b96a8", value: (i) => (bars[i] ? fmtCompact(bars[i].volume) : "–") });
          items.push({ name: "SMA 9", color: "#ffab2e", value: (i) => show(pick(vs, i), fmtCompact) });
          break;
        }
        case "fcvd":
        case "scvd": {
          const rows = ok(p.id === "fcvd" ? calc.fcvd : calc.scvd);
          if (!rows.length) continue;
          const s = add(chart.addSeries(CandlestickSeries, { ...candleOpts, priceFormat: { type: "custom", formatter: fmtCompact, minMove: 1e-9 } }, next));
          s.setData(rows.map((r) => ({ ...r, time: T(r.time) })));
          const arr = p.id === "fcvd" ? calc.fcvd : calc.scvd;
          title = `${p.label}${src(p.id === "fcvd" ? "futDelta" : "spotDelta")}`;
          items.push({ name: "", color: "#e8edf4", value: (i) => {
            const c = pick(arr, i);
            return c ? `${fmtCompact(c.close)} (${c.close >= c.open ? "+" : ""}${fmtCompact(c.close - c.open)})` : "–";
          } });
          break;
        }
        case "funding": {
          const vals = data.funding;
          if (!vals.some((v) => v != null)) continue;
          const s = add(chart.addSeries(HistogramSeries, { priceLineVisible: false, priceFormat: { type: "custom", formatter: fmtFunding, minMove: 1e-6 } }, next));
          s.setData(ok(vals.map((v, i) => (v == null ? null : { time: T(calc.times[i]), value: v, color: v >= 0 ? UP_A : DOWN_A }))));
          title = `${p.label}${src("funding")}`;
          items.push({ name: "", color: "#ffab2e", value: (i) => show(pick(vals, i), fmtFunding) });
          break;
        }
        case "oi": {
          const rows = ok(data.oi);
          if (!rows.length) continue;
          const s = add(chart.addSeries(CandlestickSeries, { ...candleOpts, priceFormat: { type: "custom", formatter: fmtCompact, minMove: 1 } }, next));
          s.setData(rows.map((r) => ({ ...r, time: T(r.time) })));
          const arr = data.oi;
          title = `Open interest${src("oi")}`;
          items.push({ name: "", color: "#38d4f5", value: (i) => {
            const c = pick(arr, i);
            return c ? `$${fmtCompact(c.close)} (${c.close >= c.open ? "+" : ""}${(((c.close - c.open) / (c.open || 1)) * 100).toFixed(2)}%)` : "–";
          } });
          break;
        }
        case "delta": {
          const vals = data.futDelta;
          if (!vals.some((v) => v != null)) continue;
          const s = add(chart.addSeries(HistogramSeries, { priceLineVisible: false, priceFormat: { type: "custom", formatter: fmtCompact, minMove: 1e-9 } }, next));
          s.setData(ok(vals.map((v, i) => (v == null ? null : { time: T(calc.times[i]), value: v, color: v >= 0 ? UP_A : DOWN_A }))));
          title = `${p.label}${src("futDelta")}`;
          items.push({ name: "", color: "#e8edf4", value: (i) => show(pick(vals, i), fmtCompact) });
          break;
        }
        case "ls": {
          const vals = data.longShort;
          if (!vals.some((v) => v != null)) continue;
          const s = add(
            chart.addSeries(
              BaselineSeries,
              {
                baseValue: { type: "price", price: 1 },
                topLineColor: UP,
                topFillColor1: "rgba(34,211,154,0.25)",
                topFillColor2: "rgba(34,211,154,0.02)",
                bottomLineColor: DOWN,
                bottomFillColor1: "rgba(255,79,107,0.02)",
                bottomFillColor2: "rgba(255,79,107,0.25)",
                priceLineVisible: false,
                priceFormat: { type: "custom", formatter: fmtNum, minMove: 0.01 },
              },
              next,
            ),
          );
          s.setData(ok(vals.map((v, i) => (v == null ? null : { time: T(calc.times[i]), value: v }))));
          title = `${p.label}${src("longShort")}`;
          items.push({ name: "", color: "#a78bfa", value: (i) => show(pick(vals, i), fmtNum) });
          break;
        }
        case "rsi": {
          if (!calc.r) continue;
          const s = line(calc.r, { color: "#a78bfa", width: 2, pane: next, fmt: fmtNum });
          [70, 30].forEach((lv) => s.createPriceLine({ price: lv, color: "rgba(139,150,168,0.5)", lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false, title: "" }));
          const r = calc.r;
          items.push({ name: "", color: "#a78bfa", value: (i) => show(pick(r, i), fmtNum) });
          break;
        }
        case "macd": {
          if (!calc.m) continue;
          const m = calc.m;
          const fmt = (v: number) => fmtPrice(v);
          const h = add(chart.addSeries(HistogramSeries, { priceLineVisible: false, priceFormat: { type: "custom", formatter: fmt, minMove: 1e-12 } }, next));
          h.setData(ok(m.hist.map((v, i) => (v == null ? null : { time: T(calc.times[i]), value: v, color: v >= 0 ? UP_A : DOWN_A }))));
          line(m.line, { color: "#38d4f5", pane: next, fmt });
          line(m.signal, { color: "#ff6a3d", pane: next, fmt });
          items.push({ name: "MACD", color: "#38d4f5", value: (i) => show(pick(m.line, i), fmt) });
          items.push({ name: "Sinyal", color: "#ff6a3d", value: (i) => show(pick(m.signal, i), fmt) });
          items.push({ name: "Hist", color: "#8b96a8", value: (i) => show(pick(m.hist, i), fmt) });
          break;
        }
        default:
          continue;
      }
      pane = next;
      lg.push({ id: p.id, title, items });
    }
    setLegends(lg);

    // Tinggi pane: utama selalu dominan.
    const panes = chart.panes();
    const n = panes.length - 1;
    panes.forEach((p, i) => p.setStretchFactor(i === 0 ? Math.max(3, n * 0.95) : 1));

    // Pertahankan posisi geser saat data disegarkan; atur ulang saat koin/tf berganti.
    const key = `${data.coin}:${data.tf}:${cfg.type}`;
    const len = calc.bars.length;
    if (viewKey.current.startsWith(`${data.coin}:${data.tf}:`) && saved) ts.setVisibleLogicalRange(saved);
    else ts.setVisibleLogicalRange({ from: Math.max(0, len - (compact ? 110 : 170)), to: len + 6 } as { from: Logical; to: Logical });
    viewKey.current = key;
    dirty.current = true;
  }, [calc, data, cfg.type, cfg.inds, cfg.compare, cmp, compact]);

  /* ---------- gambar */
  const storeKey = `aqta:draw:v1:${cfg.coin}`;
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const pending = useRef<Drawing | null>(null);
  const measure = useRef<Drawing | null>(null);
  const zoomBox = useRef<{ x0: number; x1: number } | null>(null);
  const downAt = useRef<{ x: number; y: number } | null>(null);
  const hot = useRef<string | null>(null);
  const dirty = useRef(true);
  const [textAt, setTextAt] = useState<{ x: number; y: number; pt: Pt } | null>(null);
  const [textDraft, setTextDraft] = useState("");

  useEffect(() => {
    try {
      setDrawings(JSON.parse(localStorage.getItem(storeKey) ?? "[]") as Drawing[]);
    } catch {
      setDrawings([]);
    }
  }, [storeKey]);
  const commit = useCallback(
    (next: Drawing[]) => {
      setDrawings(next);
      try {
        localStorage.setItem(storeKey, JSON.stringify(next));
      } catch {}
    },
    [storeKey],
  );
  const lastClear = useRef(clearSig);
  useEffect(() => {
    if (clearSig === lastClear.current) return;
    lastClear.current = clearSig;
    if (active) commit([]);
    measure.current = null;
  }, [clearSig, active, commit]);
  useEffect(() => {
    pending.current = null;
    zoomBox.current = null;
    if (tool !== "measure") measure.current = null;
    dirty.current = true;
  }, [tool]);
  useEffect(() => {
    dirty.current = true;
  }, [drawings, hidden]);

  const mapper = useCallback((): Mapper | null => {
    const chart = chartRef.current;
    const main = mainRef.current;
    const el = host.current;
    if (!chart || !main || !calc || !el) return null;
    const times = calc.times;
    const s = TF_SEC[cfg.tf] ?? 3600;
    const n = times.length;
    const toLogical = (t: number) => {
      if (t <= times[0]) return (t - times[0]) / s;
      if (t >= times[n - 1]) return n - 1 + (t - times[n - 1]) / s;
      let lo = 0;
      let hi = n - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (times[mid] <= t) lo = mid;
        else hi = mid;
      }
      return lo + (t - times[lo]) / (times[hi] - times[lo] || s);
    };
    const ts = chart.timeScale();
    return {
      x: (t) => ts.logicalToCoordinate(toLogical(t) as Logical),
      y: (p) => main.priceToCoordinate(p),
      w: el.clientWidth - chart.priceScale("right").width(),
      h: chart.panes()[0]?.getHeight() ?? el.clientHeight,
      fmt: fmtPrice,
      bars: (a, b) => Math.round(toLogical(b) - toLogical(a)),
      dur: (a, b) => fmtDur(b - a),
    };
  }, [calc, cfg.tf]);

  const toPt = useCallback(
    (x: number, y: number): Pt | null => {
      const chart = chartRef.current;
      const main = mainRef.current;
      if (!chart || !main || !calc) return null;
      const logical = chart.timeScale().coordinateToLogical(x);
      const price = main.coordinateToPrice(y);
      if (logical == null || price == null) return null;
      const s = TF_SEC[cfg.tf] ?? 3600;
      const n = calc.times.length;
      const li = Math.round(logical);
      const t = li >= 0 && li < n ? calc.times[li] + (logical - li) * s : calc.times[n - 1] + (logical - (n - 1)) * s;
      if (magnet && li >= 0 && li < n) {
        const b = calc.bars[li];
        const near = [b.open, b.high, b.low, b.close].reduce((a, c) => (Math.abs(c - price) < Math.abs(a - price) ? c : a));
        return { t: calc.times[li], p: near };
      }
      return { t, p: price };
    },
    [calc, cfg.tf, magnet],
  );

  // Render overlay: hanya saat geometri chart atau gambar berubah.
  useEffect(() => {
    let raf = 0;
    let lastSig = "";
    let lastPanes = "";
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const chart = chartRef.current;
      const cv = canvas.current;
      const el = host.current;
      if (!chart || !cv || !el) return;
      const panes = chart.panes().map((p) => p.getHeight());
      const ps = panes.join(",");
      if (ps !== lastPanes) {
        lastPanes = ps;
        const tops: number[] = [];
        let acc = 0;
        panes.forEach((h) => {
          tops.push(acc);
          acc += h + 1;
        });
        setPaneTops(tops);
      }
      const m = mapper();
      if (!m) return;
      const r = chart.timeScale().getVisibleLogicalRange();
      const sig = `${r?.from},${r?.to},${el.clientWidth},${el.clientHeight},${m.h},${m.w},${m.y(1)},${m.y(2)}`;
      if (sig === lastSig && !dirty.current) return;
      lastSig = sig;
      dirty.current = false;
      const dpr = window.devicePixelRatio || 1;
      const W = el.clientWidth;
      const H = el.clientHeight;
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
        cv.width = Math.round(W * dpr);
        cv.height = Math.round(H * dpr);
        cv.style.width = `${W}px`;
        cv.style.height = `${H}px`;
      }
      const ctx = cv.getContext("2d")!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (!hidden) drawAll(ctx, drawings, m, hot.current);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, m.w, m.h);
      ctx.clip();
      if (pending.current) drawOne(ctx, pending.current, m, true);
      if (measure.current) drawOne(ctx, measure.current, m);
      if (zoomBox.current) {
        ctx.fillStyle = "rgba(56,212,245,0.12)";
        ctx.fillRect(Math.min(zoomBox.current.x0, zoomBox.current.x1), 0, Math.abs(zoomBox.current.x1 - zoomBox.current.x0), m.h);
      }
      ctx.restore();
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [mapper, drawings, hidden]);

  const local = (e: React.PointerEvent) => {
    const r = host.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const finish = (d: Drawing) => {
    pending.current = null;
    if (d.kind === "measure") measure.current = d;
    else commit([...drawings, d]);
    dirty.current = true;
    if (d.kind !== "measure") setTool("cursor");
  };

  const onDown = (e: React.PointerEvent) => {
    onActivate();
    if (tool === "cursor") return;
    const { x, y } = local(e);
    const m = mapper();
    if (!m || y > m.h || x > m.w) return;
    e.preventDefault();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    downAt.current = { x, y };
    if (tool === "zoom") {
      zoomBox.current = { x0: x, x1: x };
      return;
    }
    if (tool === "eraser") {
      if (locked) return;
      let best: Drawing | null = null;
      let dist = 8;
      for (const d of drawings) {
        const h = hitTest(d, m, x, y);
        if (h <= dist) {
          dist = h;
          best = d;
        }
      }
      if (best) commit(drawings.filter((d) => d !== best));
      return;
    }
    if (locked) return;
    const pt = toPt(x, y);
    if (!pt) return;
    if (tool === "text") {
      setTextAt({ x, y, pt });
      setTextDraft("");
      return;
    }
    if (tool === "brush") {
      pending.current = { id: crypto.randomUUID(), kind: "brush", pts: [pt], color };
      return;
    }
    const kind = tool as Drawing["kind"];
    const need = CLICKS[kind];
    const cur = pending.current;
    if (!cur) {
      if (kind === "measure") measure.current = null;
      const d: Drawing = { id: crypto.randomUUID(), kind, pts: need === 1 ? [pt] : [pt, pt], color };
      if (need === 1) finish(d);
      else pending.current = d;
    } else {
      cur.pts[cur.pts.length - 1] = pt;
      if (cur.pts.length >= need) finish(cur);
      else cur.pts.push(pt);
    }
    dirty.current = true;
  };

  const onMoveP = (e: React.PointerEvent) => {
    if (tool === "cursor") return;
    const { x, y } = local(e);
    if (zoomBox.current) {
      zoomBox.current.x1 = x;
      dirty.current = true;
      return;
    }
    if (tool === "eraser") {
      const m = mapper();
      if (!m) return;
      let best: string | null = null;
      let dist = 8;
      for (const d of drawings) {
        const h = hitTest(d, m, x, y);
        if (h <= dist) {
          dist = h;
          best = d.id;
        }
      }
      if (best !== hot.current) {
        hot.current = best;
        dirty.current = true;
      }
      return;
    }
    const cur = pending.current;
    if (!cur) return;
    const pt = toPt(x, y);
    if (!pt) return;
    if (cur.kind === "brush") cur.pts.push(pt);
    else cur.pts[cur.pts.length - 1] = pt;
    dirty.current = true;
  };

  const onUp = (e: React.PointerEvent) => {
    const { x, y } = local(e);
    const start = downAt.current;
    downAt.current = null;
    if (zoomBox.current) {
      const { x0 } = zoomBox.current;
      zoomBox.current = null;
      const ts = chartRef.current?.timeScale();
      if (ts && Math.abs(x - x0) > 8) {
        const a = ts.coordinateToLogical(Math.min(x, x0));
        const b = ts.coordinateToLogical(Math.max(x, x0));
        if (a != null && b != null) ts.setVisibleLogicalRange({ from: a, to: b });
      }
      setTool("cursor");
      dirty.current = true;
      return;
    }
    const cur = pending.current;
    if (!cur) return;
    if (cur.kind === "brush") {
      if (cur.pts.length > 1) finish(cur);
      else pending.current = null;
      return;
    }
    // Seret lalu lepas = selesai (enak untuk layar sentuh).
    if (start && Math.hypot(x - start.x, y - start.y) > 6 && cur.pts.length === CLICKS[cur.kind]) {
      const pt = toPt(x, y);
      if (pt) cur.pts[cur.pts.length - 1] = pt;
      finish(cur);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!active || (e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "Escape") {
        pending.current = null;
        measure.current = null;
        zoomBox.current = null;
        dirty.current = true;
        setTool("cursor");
      }
      if ((e.key === "Delete" || e.key === "Backspace") && drawings.length && !locked) commit(drawings.slice(0, -1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, drawings, locked, commit, setTool]);

  /* ---------- screenshot */
  const shoot = useCallback(() => {
    const chart = chartRef.current;
    const cv = canvas.current;
    if (!chart || !cv) return;
    const shot = chart.takeScreenshot();
    const out = document.createElement("canvas");
    out.width = shot.width;
    out.height = shot.height + 40;
    const ctx = out.getContext("2d")!;
    ctx.fillStyle = "#0c1016";
    ctx.fillRect(0, 0, out.width, out.height);
    const k = shot.width / (host.current?.clientWidth || shot.width);
    ctx.font = `600 ${14 * k}px system-ui, sans-serif`;
    ctx.fillStyle = "#e8edf4";
    ctx.fillText(`${cfg.coin}USDT perp · ${cfg.tf} · ${data?.exchange ?? ""}`, 12 * k, 26 * k);
    ctx.fillStyle = "#ffab2e";
    ctx.textAlign = "right";
    ctx.fillText("AQUANT LAB", out.width - 12 * k, 26 * k);
    ctx.textAlign = "left";
    ctx.drawImage(shot, 0, 40);
    if (!hidden) ctx.drawImage(cv, 0, 40, shot.width, shot.height);
    const a = document.createElement("a");
    a.download = `aqta-${cfg.coin}-${cfg.tf}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "")}.png`;
    a.href = out.toDataURL("image/png");
    a.click();
  }, [cfg.coin, cfg.tf, data?.exchange, hidden]);
  useEffect(() => {
    if (active) registerShot(shoot);
  }, [active, shoot, registerShot]);

  /* ---------- legenda */
  const n = calc?.bars.length ?? 0;
  const idx = hover != null && hover >= 0 && hover < n ? hover : n - 1;
  const bar = calc?.bars[idx];
  const prev = calc?.bars[idx - 1];
  const chg = bar && prev ? ((bar.close - prev.close) / prev.close) * 100 : null;
  const drawing = tool !== "cursor";

  return (
    <div
      className={`relative flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border bg-panel ${active ? "border-tick/50" : "border-line"}`}
      onPointerDownCapture={onActivate}
    >
      <div className="relative min-h-0 flex-1">
        <div ref={host} className="absolute inset-0" />
        <canvas
          ref={canvas}
          className={`absolute inset-0 z-[5] ${drawing ? "touch-none" : "pointer-events-none"} ${tool === "eraser" ? "cursor-pointer" : drawing ? "cursor-crosshair" : ""}`}
          onPointerDown={onDown}
          onPointerMove={onMoveP}
          onPointerUp={onUp}
        />
        {/* Tanda air */}
        <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 select-none font-mono text-[34px] font-bold tracking-[0.2em] text-fg/[0.035] whitespace-nowrap" style={{ top: Math.max(40, (paneTops[1] ?? 300) / 2 - 24) }}>
          AQUANT LAB
        </div>
        {/* Legenda per pane */}
        {calc && bar && (
          <div className="pointer-events-none absolute top-1.5 left-2 right-20 z-[6] flex flex-col gap-0.5 text-[11.5px]">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <span className="font-semibold text-fg">
                {cfg.coin}USDT <span className="font-normal text-fg-dim">· {cfg.tf} · {data?.exchange}</span>
              </span>
              <span className={`flex gap-2 font-mono ${bar.close >= bar.open ? "text-up" : "text-down"}`}>
                <span>
                  <span className="text-fg-dim">O</span>
                  {fmtPrice(bar.open)}
                </span>
                <span>
                  <span className="text-fg-dim">H</span>
                  {fmtPrice(bar.high)}
                </span>
                <span>
                  <span className="text-fg-dim">L</span>
                  {fmtPrice(bar.low)}
                </span>
                <span>
                  <span className="text-fg-dim">C</span>
                  {fmtPrice(bar.close)}
                </span>
                {chg != null && <span>{`${chg >= 0 ? "+" : ""}${chg.toFixed(2)}%`}</span>}
              </span>
            </div>
            {legends[0]?.items.map((it) => (
              <span key={it.name} className="flex gap-1.5 font-mono">
                <span style={{ color: it.color }}>{it.name}</span>
                <span className="text-fg">{it.value(idx)}</span>
              </span>
            ))}
          </div>
        )}
        {legends.slice(1).map((l, k) => (
          <div
            key={l.id}
            className="group absolute left-2 z-[6] flex max-w-[calc(100%-90px)] items-center gap-2 truncate text-[11px]"
            style={{ top: (paneTops[k + 1] ?? -100) + 3 }}
          >
            <span className="truncate text-fg-dim">{l.title}</span>
            {l.items.map((it, j) => (
              <span key={j} className="flex gap-1 font-mono">
                {it.name && <span style={{ color: it.color }}>{it.name}</span>}
                <span style={{ color: it.name ? "#e8edf4" : it.color }}>{it.value(idx)}</span>
              </span>
            ))}
            <button
              type="button"
              title="Sembunyikan"
              onClick={() => onToggleInd(l.id as IndId)}
              className="rounded px-1 text-fg-faint opacity-0 transition group-hover:opacity-100 hover:bg-raised hover:text-fg"
            >
              ×
            </button>
          </div>
        ))}
        {textAt && (
          <form
            className="absolute z-20"
            style={{ left: textAt.x, top: textAt.y - 16 }}
            onSubmit={(e) => {
              e.preventDefault();
              if (textDraft.trim()) commit([...drawings, { id: crypto.randomUUID(), kind: "text", pts: [textAt.pt], color, text: textDraft.trim() }]);
              setTextAt(null);
              setTool("cursor");
            }}
          >
            <input
              autoFocus
              value={textDraft}
              onChange={(e) => setTextDraft(e.target.value)}
              onBlur={() => setTextAt(null)}
              onKeyDown={(e) => e.key === "Escape" && setTextAt(null)}
              placeholder="Tulis catatan, Enter"
              className="input h-7 w-48 text-[12px]"
            />
          </form>
        )}
        {!data && !error && <div className="absolute inset-0 z-[6] grid place-items-center text-[12px] text-fg-dim">Memuat {cfg.coin}…</div>}
        {error && !data && <div className="absolute inset-0 grid place-items-center px-6 text-center text-[12px] text-down">{error}</div>}
      </div>
    </div>
  );
}
