"use client";

import { Camera, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import type { HeatmapData } from "@/app/api/derivs/heatmap/route";
import { Icon } from "@/components/icons";
import { Notice, useApi } from "@/components/ui";
import { price as fmtPrice, usd } from "@/lib/format";

/* ------------------------------------------------------------------ konstanta */

const RANGES: [string, string][] = [
  ["12h", "12 jam"],
  ["24h", "24 jam"],
  ["48h", "48 jam"],
  ["3d", "3 hari"],
  ["1w", "1 minggu"],
  ["2w", "2 minggu"],
  ["1M", "1 bulan"],
  ["3M", "3 bulan"],
];
const MODELS: [string, string, string][] = [
  ["1", "Model 1", "Sederhana: hanya kenaikan OI, long/short 50:50, leverage 10–100x, histori 3 hari."],
  ["2", "Model 2", "Porsi long/short dari volume taker, OI turun = posisi ditutup, leverage 5–100x, histori 7 hari."],
  ["3", "Model 3", "Paling lengkap: Model 2 + perputaran posisi dari volume, leverage 3–100x, peluruhan posisi lama, histori 30 hari."],
];
const EXCH: [string, string][] = [
  ["okx", "OKX"],
  ["binance", "Binance"],
  ["bybit", "Bybit"],
];
const QUICK = ["BTC", "ETH", "SOL", "XRP", "DOGE", "BNB", "HYPE", "SUI", "ADA", "LINK"];

const PALETTES: Record<string, string[]> = {
  Viridis: ["#440154", "#482878", "#3e4989", "#31688e", "#26828e", "#1f9e89", "#35b779", "#6ece58", "#b5de2b", "#fde725"],
  Magma: ["#000004", "#1c1044", "#4f127b", "#812581", "#b5367a", "#e55964", "#fb8761", "#fec287", "#fcfdbf"],
  Inferno: ["#000004", "#1f0c48", "#550f6d", "#88226a", "#ba3655", "#e35933", "#f98e09", "#f9c932", "#fcffa4"],
  Plasma: ["#0d0887", "#46039f", "#7201a8", "#9c179e", "#bd3786", "#d8576b", "#ed7953", "#fb9f3a", "#fdca26", "#f0f921"],
  Turbo: ["#30123b", "#4662d7", "#36aaf9", "#1ae4b6", "#72fe5e", "#c8ef34", "#faba39", "#f66b19", "#cb2a04", "#7a0403"],
  AQUANT: ["#0b0e11", "#1a1430", "#3a1f5e", "#7a2e6e", "#c2455a", "#ff6a3d", "#ffab2e", "#ffe08a"],
};

type Lens = "heat" | "long" | "short";
type Layout = "single" | "oi" | "profile";
type Tool = "pan" | "measure";
interface Display {
  candles: boolean;
  priceLine: boolean;
  grid: boolean;
  crosshair: boolean;
  levels: boolean;
}

const AXIS_W = 66;
const AXIS_H = 24;
const OI_H = 90;
const PROFILE_W = 90;

/* ------------------------------------------------------------------ util */

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lut(stops: string[], reverse: boolean): Uint8ClampedArray {
  const s = (reverse ? [...stops].reverse() : stops).map(hex);
  const out = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = (i / 255) * (s.length - 1);
    const k = Math.min(s.length - 2, Math.floor(t));
    const f = t - k;
    for (let c = 0; c < 3; c++) out[i * 3 + c] = s[k][c] + (s[k + 1][c] - s[k][c]) * f;
  }
  return out;
}

function decode(b64: string): Uint16Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Uint16Array(bytes.buffer);
}

function niceStep(span: number, target: number) {
  const raw = span / target;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= raw) return m * p;
  return 10 * p;
}

const TIME_STEPS = [300, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400, 172800, 604800, 1209600, 2592000];
const fmtTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false });
const fmtDay = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short" });
const fmtFull = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
const WIB = 7 * 3600;

function compactUsd(n: number) {
  return usd(n).replace("$", "");
}

/* ------------------------------------------------------------------ komponen */

/** Heatmap likuidasi interaktif: zoom/geser, ukur, lensa, palet, intensitas, layout, screenshot, level kunci & ringkasan. */
export function LiqHeatmap({ initialCoin = "BTC" }: { initialCoin?: string }) {
  const [coin, setCoin] = useState(initialCoin.toUpperCase());
  const [draft, setDraft] = useState(initialCoin.toUpperCase());
  const [model, setModel] = useState("3");
  const [mode, setMode] = useState<"pair" | "coin">("pair");
  const [ex, setEx] = useState("okx");
  const [range, setRange] = useState("24h");
  const [layout, setLayout] = useState<Layout>("single");
  const [tool, setTool] = useState<Tool>("pan");
  const [lens, setLens] = useState<Lens>("heat");
  const [palette, setPalette] = useState("Viridis");
  const [reverse, setReverse] = useState(false);
  const [intensity, setIntensity] = useState<[number, number]>([8, 100]);
  const [display, setDisplay] = useState<Display>({ candles: true, priceLine: true, grid: false, crosshair: true, levels: true });
  const [menu, setMenu] = useState<null | "display" | "colours">(null);
  const [nonce, setNonce] = useState(0);

  const url = `/api/derivs/heatmap?coin=${encodeURIComponent(coin)}&range=${range}&model=${model}&mode=${mode}&ex=${ex}&n=${nonce}`;
  const { data, error, loading } = useApi<HeatmapData>(url, 60_000);

  const decoded = useMemo(() => {
    if (!data) return null;
    const L = decode(data.long);
    const S = decode(data.short);
    const k = data.scale / 65535;
    return { L, S, k, cols: data.times.length, bins: data.bins };
  }, [data]);

  // Nilai maksimum lensa aktif (USD) untuk skala intensitas.
  const lensMax = useMemo(() => {
    if (!decoded) return 1;
    let m = 0;
    for (let i = 0; i < decoded.L.length; i++) {
      const v = lens === "long" ? decoded.L[i] : lens === "short" ? decoded.S[i] : decoded.L[i] + decoded.S[i];
      if (v > m) m = v;
    }
    return Math.max(1, m * decoded.k);
  }, [decoded, lens]);

  /* ---------- gambar heatmap ke kanvas offscreen (1 piksel = 1 sel) */
  const offscreen = useMemo(() => {
    if (!decoded || typeof document === "undefined") return null;
    const { L, S, k, cols, bins } = decoded;
    const c = document.createElement("canvas");
    c.width = Math.max(1, cols);
    c.height = Math.max(1, bins);
    const ctx = c.getContext("2d")!;
    const img = ctx.createImageData(c.width, c.height);
    const table = lut(PALETTES[palette], reverse);
    const lo = (intensity[0] / 100) * lensMax;
    const hi = Math.max(lo + 1, (intensity[1] / 100) * lensMax);
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < bins; j++) {
        const idx = i * bins + j;
        const v = (lens === "long" ? L[idx] : lens === "short" ? S[idx] : L[idx] + S[idx]) * k;
        const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
        const li = Math.round(t * 255) * 3;
        const p = ((bins - 1 - j) * cols + i) * 4;
        img.data[p] = table[li];
        img.data[p + 1] = table[li + 1];
        img.data[p + 2] = table[li + 2];
        img.data[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return { canvas: c, bg: `rgb(${table[0]},${table[1]},${table[2]})` };
  }, [decoded, palette, reverse, intensity, lens, lensMax]);

  /* ---------- tampilan (zoom/geser) */
  const view = useRef({ c0: 0, c1: 1, p0: 0, p1: 1 });
  const resetView = useCallback(() => {
    if (!data) return;
    const cols = data.times.length;
    view.current = { c0: 0, c1: cols * 1.03, p0: data.lo, p1: data.lo + data.step * data.bins };
  }, [data]);
  useEffect(() => resetView(), [resetView]);

  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useRef({ w: 0, h: 0 });
  const hover = useRef<{ x: number; y: number } | null>(null);
  const drag = useRef<{ x: number; y: number; v: typeof view.current; measure?: { x: number; y: number } } | null>(null);
  const measure = useRef<{ a: { c: number; p: number }; b: { c: number; p: number } } | null>(null);
  const frame = useRef(0);

  const plot = useCallback(() => {
    const { w, h } = size.current;
    const bottomPane = layout === "oi" ? OI_H : 0;
    const right = layout === "profile" ? PROFILE_W : 0;
    return { x: 0, y: 0, w: Math.max(10, w - AXIS_W - right), h: Math.max(10, h - AXIS_H - bottomPane), profileW: right, oiH: bottomPane };
  }, [layout]);

  const draw = useCallback(() => {
    const cv = canvas.current;
    if (!cv || !data || !decoded || !offscreen) return;
    const ctx = cv.getContext("2d")!;
    const dpr = window.devicePixelRatio || 1;
    const { w, h } = size.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const P = plot();
    const v = view.current;
    const X = (c: number) => ((c - v.c0) / (v.c1 - v.c0)) * P.w;
    const Y = (p: number) => P.h - ((p - v.p0) / (v.p1 - v.p0)) * P.h;
    const gridHi = data.lo + data.step * data.bins;

    // Latar & heatmap
    ctx.fillStyle = offscreen.bg;
    ctx.fillRect(0, 0, P.w, P.h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, P.w, P.h);
    ctx.clip();
    const sy = (p: number) => data.bins - (p - data.lo) / data.step;
    const srcX0 = Math.max(0, v.c0);
    const srcX1 = Math.min(decoded.cols, v.c1);
    const srcP0 = Math.max(data.lo, v.p0);
    const srcP1 = Math.min(gridHi, v.p1);
    if (srcX1 > srcX0 && srcP1 > srcP0) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(offscreen.canvas, srcX0, sy(srcP1), srcX1 - srcX0, sy(srcP0) - sy(srcP1), X(srcX0), Y(srcP1), X(srcX1) - X(srcX0), Y(srcP0) - Y(srcP1));
    }
    // Perpanjang kolom terakhir ke kanan (level aktif saat ini)
    if (v.c1 > decoded.cols && srcP1 > srcP0) {
      ctx.drawImage(offscreen.canvas, decoded.cols - 1, sy(srcP1), 1, sy(srcP0) - sy(srcP1), X(decoded.cols), Y(srcP1), X(v.c1) - X(decoded.cols), Y(srcP0) - Y(srcP1));
    }

    // Grid harga
    const pStep = niceStep(v.p1 - v.p0, Math.max(4, P.h / 46));
    const ticks: number[] = [];
    for (let p = Math.ceil(v.p0 / pStep) * pStep; p <= v.p1; p += pStep) ticks.push(p);
    if (display.grid) {
      ctx.strokeStyle = "rgba(255,255,255,0.07)";
      ctx.lineWidth = 1;
      for (const p of ticks) {
        ctx.beginPath();
        ctx.moveTo(0, Math.round(Y(p)) + 0.5);
        ctx.lineTo(P.w, Math.round(Y(p)) + 0.5);
        ctx.stroke();
      }
    }

    // Candle
    if (display.candles) {
      const colW = P.w / (v.c1 - v.c0);
      const bw = Math.max(1, Math.min(9, colW * 0.62));
      const i0 = Math.max(0, Math.floor(v.c0));
      const i1 = Math.min(data.candles.length - 1, Math.ceil(v.c1));
      for (let i = i0; i <= i1; i++) {
        const c = data.candles[i];
        const up = c.close >= c.open;
        const cx = X(i + 0.5);
        ctx.strokeStyle = up ? "#3ff0b4" : "#ff5c8a";
        ctx.fillStyle = up ? "#3ff0b4" : "#ff5c8a";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx, Y(c.high));
        ctx.lineTo(cx, Y(c.low));
        ctx.stroke();
        const top = Y(Math.max(c.open, c.close));
        const hgt = Math.max(1, Math.abs(Y(c.open) - Y(c.close)));
        ctx.fillRect(cx - bw / 2, top, bw, hgt);
      }
    }

    // Level kunci: garis putus-putus di harga asli, label berupa pill gelap yang dijauhkan satu sama lain agar terbaca di atas heatmap
    if (display.levels) {
      ctx.font = "bold 10.5px ui-monospace, monospace";
      const GAP = 15;
      const items: { y: number; ly: number; color: string; text: string }[] = [];
      for (const [list, color] of [
        [data.above, "#ff5c8a"],
        [data.below, "#3ff0b4"],
      ] as const) {
        for (const l of list) {
          const y = Y(l.price);
          if (y < 0 || y > P.h) continue;
          items.push({ y, ly: y, color, text: compactUsd(l.usd) });
        }
      }
      items.sort((a, b) => a.y - b.y);
      for (let i = 1; i < items.length; i++) items[i].ly = Math.max(items[i].ly, items[i - 1].ly + GAP);
      if (items.length) {
        const last = items.length - 1;
        items[last].ly = Math.min(items[last].ly, P.h - 8);
        for (let i = last - 1; i >= 0; i--) items[i].ly = Math.min(items[i].ly, items[i + 1].ly - GAP);
      }
      for (const it of items) {
        ctx.strokeStyle = it.color;
        ctx.globalAlpha = 0.9;
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.moveTo(P.w - 62, it.y);
        ctx.lineTo(P.w, it.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
        const tw = ctx.measureText(it.text).width;
        const bx = P.w - 66 - tw - 8;
        ctx.fillStyle = "rgba(8,12,16,0.88)";
        ctx.beginPath();
        ctx.roundRect(bx, it.ly - 8, tw + 12, 15, 4);
        ctx.fill();
        ctx.strokeStyle = it.color;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = "#f4f7fa";
        ctx.fillText(it.text, bx + 6, it.ly + 3);
        ctx.strokeStyle = it.color;
        ctx.beginPath();
        ctx.moveTo(bx + tw + 12, it.ly);
        ctx.lineTo(P.w - 62, it.y);
        ctx.stroke();
      }
    }

    // Garis harga sekarang
    if (display.priceLine) {
      const y = Math.round(Y(data.price)) + 0.5;
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(P.w, y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Alat ukur
    const m = measure.current;
    if (m) {
      const ax = X(m.a.c);
      const ay = Y(m.a.p);
      const bx = X(m.b.c);
      const by = Y(m.b.p);
      const upM = m.b.p >= m.a.p;
      ctx.fillStyle = upM ? "rgba(63,240,180,0.18)" : "rgba(255,92,138,0.18)";
      ctx.strokeStyle = upM ? "#3ff0b4" : "#ff5c8a";
      ctx.fillRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
      ctx.strokeRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
      const dp = m.b.p - m.a.p;
      const bars = Math.round(m.b.c - m.a.c);
      const secs = Math.abs(bars) * (data.times.length > 1 ? data.times[1] - data.times[0] : 0);
      const dur = secs >= 86400 ? `${(secs / 86400).toFixed(1)} hari` : `${(secs / 3600).toFixed(1)} jam`;
      const label = `${dp >= 0 ? "+" : ""}${fmtPrice(dp)} (${((dp / m.a.p) * 100).toFixed(2)}%) · ${Math.abs(bars)} bar · ${dur}`;
      ctx.font = "600 11px ui-sans-serif, system-ui";
      const tw = ctx.measureText(label).width + 14;
      const lx = Math.min(P.w - tw - 4, Math.max(4, (ax + bx) / 2 - tw / 2));
      const ly = Math.max(4, Math.min(ay, by) - 26);
      ctx.fillStyle = upM ? "#0f8f68" : "#b0234f";
      ctx.beginPath();
      ctx.roundRect(lx, ly, tw, 20, 5);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.fillText(label, lx + 7, ly + 14);
    }

    // Crosshair & tooltip
    const hv = hover.current;
    let tipPrice: number | null = null;
    if (hv && display.crosshair && hv.x < P.w && hv.y < P.h && !drag.current) {
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hv.x, 0);
      ctx.lineTo(hv.x, P.h);
      ctx.moveTo(0, hv.y);
      ctx.lineTo(P.w, hv.y);
      ctx.stroke();
      ctx.setLineDash([]);
      const c = v.c0 + (hv.x / P.w) * (v.c1 - v.c0);
      const p = v.p0 + ((P.h - hv.y) / P.h) * (v.p1 - v.p0);
      tipPrice = p;
      const ci = Math.min(decoded.cols - 1, Math.max(0, Math.floor(c)));
      const bj = Math.floor((p - data.lo) / data.step);
      const inGrid = bj >= 0 && bj < decoded.bins;
      const lv = inGrid ? decoded.L[ci * decoded.bins + bj] * decoded.k : 0;
      const sv = inGrid ? decoded.S[ci * decoded.bins + bj] * decoded.k : 0;
      const cd = data.candles[ci];
      const lines = [
        fmtFull.format(data.times[ci] * 1000) + " WIB",
        `Harga  ${fmtPrice(p)}`,
        `Likuidasi long   $${compactUsd(lv)}`,
        `Likuidasi short  $${compactUsd(sv)}`,
        cd ? `O ${fmtPrice(cd.open)}  H ${fmtPrice(cd.high)}` : "",
        cd ? `L ${fmtPrice(cd.low)}  C ${fmtPrice(cd.close)}` : "",
      ].filter(Boolean);
      ctx.font = "11px ui-monospace, monospace";
      const tw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 18;
      const th = lines.length * 16 + 10;
      let tx = hv.x + 14;
      let ty = hv.y + 14;
      if (tx + tw > P.w) tx = hv.x - tw - 14;
      if (ty + th > P.h) ty = hv.y - th - 14;
      ctx.fillStyle = "rgba(8,10,16,0.92)";
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.beginPath();
      ctx.roundRect(tx, ty, tw, th, 8);
      ctx.fill();
      ctx.stroke();
      lines.forEach((l, i) => {
        ctx.fillStyle = i === 0 ? "#9aa7a1" : i === 2 ? "#3ff0b4" : i === 3 ? "#ff5c8a" : "#e6e9ef";
        ctx.fillText(l, tx + 9, ty + 20 + i * 16);
      });
    }
    ctx.restore();

    // Profil (level aktif sekarang) di kanan plot
    if (P.profileW) {
      const px = P.w;
      ctx.fillStyle = "#0b0e14";
      ctx.fillRect(px, 0, P.profileW, P.h);
      const last = decoded.cols - 1;
      let mx = 1;
      for (let j = 0; j < decoded.bins; j++) mx = Math.max(mx, decoded.L[last * decoded.bins + j] + decoded.S[last * decoded.bins + j]);
      const bh = Math.max(1, P.h / ((v.p1 - v.p0) / data.step));
      for (let j = 0; j < decoded.bins; j++) {
        const pj = data.lo + (j + 0.5) * data.step;
        const y = Y(pj);
        if (y < -bh || y > P.h + bh) continue;
        const lv = decoded.L[last * decoded.bins + j];
        const sv = decoded.S[last * decoded.bins + j];
        if (lens !== "short" && lv) {
          ctx.fillStyle = "rgba(63,240,180,0.8)";
          ctx.fillRect(px + 2, y - bh / 2, ((P.profileW - 6) * lv) / mx, Math.max(1, bh - 0.5));
        }
        if (lens !== "long" && sv) {
          ctx.fillStyle = "rgba(255,92,138,0.8)";
          ctx.fillRect(px + 2, y - bh / 2, ((P.profileW - 6) * sv) / mx, Math.max(1, bh - 0.5));
        }
      }
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.beginPath();
      ctx.moveTo(px + 0.5, 0);
      ctx.lineTo(px + 0.5, P.h);
      ctx.stroke();
    }

    // Sumbu harga
    const ax0 = P.w + P.profileW;
    ctx.fillStyle = "#0b0e14";
    ctx.fillRect(ax0, 0, AXIS_W, P.h + AXIS_H + P.oiH);
    ctx.fillStyle = "#9aa7a1";
    ctx.font = "11px ui-monospace, monospace";
    for (const p of ticks) {
      const y = Y(p);
      if (y < 8 || y > P.h - 4) continue;
      ctx.fillText(fmtPrice(p), ax0 + 6, y + 4);
    }
    const badge = (p: number, bg: string, fg: string) => {
      const y = Y(p);
      if (y < 0 || y > P.h) return;
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(ax0 + 2, y - 9, AXIS_W - 4, 18, 4);
      ctx.fill();
      ctx.fillStyle = fg;
      ctx.font = "600 11px ui-monospace, monospace";
      ctx.fillText(fmtPrice(p), ax0 + 6, y + 4);
    };
    if (display.priceLine) badge(data.price, "#f3f4f6", "#0b0e14");
    if (tipPrice != null) badge(tipPrice, "#2a3140", "#f3f4f6");

    // Panel OI
    if (P.oiH) {
      const top = P.h + AXIS_H;
      ctx.fillStyle = "#0b0e14";
      ctx.fillRect(0, top, P.w + P.profileW, P.oiH);
      const pts = data.oi.map((o, i) => [i, o] as const).filter(([, o]) => o != null) as [number, number][];
      if (pts.length > 1) {
        const vis = pts.filter(([i]) => i >= v.c0 - 1 && i <= v.c1 + 1);
        const mn = Math.min(...vis.map(([, o]) => o));
        const mxo = Math.max(...vis.map(([, o]) => o));
        const oy = (o: number) => top + P.oiH - 8 - ((o - mn) / (mxo - mn || 1)) * (P.oiH - 22);
        ctx.strokeStyle = "#38d4f5";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        vis.forEach(([i, o], k) => (k ? ctx.lineTo(X(i + 0.5), oy(o)) : ctx.moveTo(X(i + 0.5), oy(o))));
        ctx.stroke();
        ctx.fillStyle = "#9aa7a1";
        ctx.font = "11px ui-sans-serif, system-ui";
        ctx.fillText(`Open interest  ${usd(vis.at(-1)?.[1] ?? null)}`, 8, top + 14);
        ctx.font = "10px ui-monospace, monospace";
        ctx.fillText(compactUsd(mxo), ax0 + 6, top + 18);
        ctx.fillText(compactUsd(mn), ax0 + 6, top + P.oiH - 6);
      }
    }

    // Sumbu waktu
    const tTop = P.h;
    ctx.fillStyle = "#0b0e14";
    ctx.fillRect(0, tTop, P.w + P.profileW, AXIS_H);
    const tfSec = data.times.length > 1 ? data.times[1] - data.times[0] : 300;
    const secPerPx = ((v.c1 - v.c0) * tfSec) / P.w;
    const tStep = TIME_STEPS.find((s) => s / secPerPx >= 90) ?? TIME_STEPS.at(-1)!;
    const t0 = data.times[0] + v.c0 * tfSec;
    const t1 = data.times[0] + v.c1 * tfSec;
    ctx.fillStyle = "#9aa7a1";
    ctx.font = "11px ui-monospace, monospace";
    for (let t = Math.ceil((t0 + WIB) / tStep) * tStep - WIB; t <= t1; t += tStep) {
      const x = X((t - data.times[0]) / tfSec);
      if (x < 16 || x > P.w - 16) continue;
      const dayStart = (t + WIB) % 86400 === 0;
      const label = tStep >= 86400 || dayStart ? fmtDay.format(t * 1000) : fmtTime.format(t * 1000);
      ctx.fillText(label, x - ctx.measureText(label).width / 2, tTop + 16);
    }
  }, [data, decoded, offscreen, plot, display, lens]);

  const schedule = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(draw);
  }, [draw]);

  useEffect(() => schedule(), [schedule]);

  useEffect(() => {
    const el = host.current;
    const cv = canvas.current;
    if (!el || !cv) return;
    const ro = new ResizeObserver(([e]) => {
      const dpr = window.devicePixelRatio || 1;
      size.current = { w: e.contentRect.width, h: e.contentRect.height };
      cv.width = Math.round(e.contentRect.width * dpr);
      cv.height = Math.round(e.contentRect.height * dpr);
      cv.style.width = `${e.contentRect.width}px`;
      cv.style.height = `${e.contentRect.height}px`;
      schedule();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [schedule]);

  /* ---------- interaksi */
  const toData = (x: number, y: number) => {
    const P = plot();
    const v = view.current;
    return { c: v.c0 + (x / P.w) * (v.c1 - v.c0), p: v.p0 + ((P.h - y) / P.h) * (v.p1 - v.p0) };
  };
  const local = (e: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onDown = (e: RPointerEvent<HTMLCanvasElement>) => {
    const pt = local(e);
    canvas.current?.setPointerCapture(e.pointerId);
    drag.current = { ...pt, v: { ...view.current } };
    if (tool === "measure") {
      const d = toData(pt.x, pt.y);
      measure.current = { a: d, b: d };
    }
  };
  const onMove = (e: RPointerEvent<HTMLCanvasElement>) => {
    const pt = local(e);
    hover.current = pt;
    const dg = drag.current;
    if (dg) {
      if (tool === "measure" && measure.current) {
        measure.current.b = toData(pt.x, pt.y);
      } else {
        const P = plot();
        const dc = ((pt.x - dg.x) / P.w) * (dg.v.c1 - dg.v.c0);
        const dp = ((pt.y - dg.y) / P.h) * (dg.v.p1 - dg.v.p0);
        // Seret di sumbu harga = zoom vertikal
        if (dg.x > P.w + P.profileW) {
          const f = Math.exp((pt.y - dg.y) / 200);
          const mid = (dg.v.p0 + dg.v.p1) / 2;
          view.current = { ...dg.v, p0: mid - ((mid - dg.v.p0) * f), p1: mid + (dg.v.p1 - mid) * f };
        } else {
          view.current = { c0: dg.v.c0 - dc, c1: dg.v.c1 - dc, p0: dg.v.p0 + dp, p1: dg.v.p1 + dp };
        }
      }
    }
    schedule();
  };
  const onUp = () => {
    drag.current = null;
    schedule();
  };
  const onLeave = () => {
    hover.current = null;
    schedule();
  };

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = cv.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      const P = plot();
      const v = view.current;
      const f = Math.exp(e.deltaY / 400);
      if (e.shiftKey || x > P.w) {
        const p = v.p0 + ((P.h - y) / P.h) * (v.p1 - v.p0);
        view.current = { ...v, p0: p - (p - v.p0) * f, p1: p + (v.p1 - p) * f };
      } else {
        const c = v.c0 + (x / P.w) * (v.c1 - v.c0);
        view.current = { ...v, c0: c - (c - v.c0) * f, c1: c + (v.c1 - c) * f };
      }
      schedule();
    };
    cv.addEventListener("wheel", onWheel, { passive: false });
    return () => cv.removeEventListener("wheel", onWheel);
  }, [plot, schedule]);

  const zoom = (f: number) => {
    const v = view.current;
    const cm = (v.c0 + v.c1) / 2;
    const pm = data ? data.price : (v.p0 + v.p1) / 2;
    view.current = { c0: cm - (cm - v.c0) * f, c1: cm + (v.c1 - cm) * f, p0: pm - (pm - v.p0) * f, p1: pm + (v.p1 - pm) * f };
    schedule();
  };

  const screenshot = () => {
    canvas.current?.toBlob((b) => {
      if (!b) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = `aquant-heatmap-${coin}-${range}-model${model}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
  };

  /* ---------- UI */
  const total = data ? data.stats.totalLong + data.stats.totalShort : 0;
  const longPct = total ? (data!.stats.totalLong / total) * 100 : 50;
  const maxLevel = data ? Math.max(1, ...data.above.map((l) => l.usd), ...data.below.map((l) => l.usd)) : 1;
  const tfLabel = data ? ({ "5m": "5m", "15m": "15m", "1H": "1j", "4H": "4j", "1D": "1h" } as Record<string, string>)[data.tf] : "";
  const pal = lut(PALETTES[palette], reverse);
  const gradient = `linear-gradient(90deg, ${Array.from({ length: 8 }, (_, i) => {
    const k = Math.round((i / 7) * 255) * 3;
    return `rgb(${pal[k]},${pal[k + 1]},${pal[k + 2]})`;
  }).join(",")})`;

  const seg = "rounded-lg px-3 py-1.5 text-[12.5px] font-medium text-fg-dim transition hover:text-fg aria-pressed:bg-fg aria-pressed:text-canvas";
  const box = "flex items-center gap-1 rounded-2xl border border-line/40 bg-panel/80 p-1";

  return (
    <div className="flex flex-col gap-3">
      {/* Baris atas: model, pair/coin, simbol, bursa */}
      <div className="flex flex-wrap items-center gap-2">
        <div className={box} role="group" aria-label="Model">
          {MODELS.map(([id, label, desc]) => (
            <button key={id} type="button" title={desc} aria-pressed={model === id} onClick={() => setModel(id)} className={seg}>
              {label}
            </button>
          ))}
        </div>
        <div className={box} role="group" aria-label="Pair atau koin">
          <button type="button" aria-pressed={mode === "pair"} onClick={() => setMode("pair")} className={seg}>
            Pair
          </button>
          <button type="button" aria-pressed={mode === "coin"} onClick={() => setMode("coin")} className={seg} title="Gabungan OKX + Binance + Bybit">
            Coin
          </button>
        </div>
        <form
          className={`${box} pl-2`}
          onSubmit={(e) => {
            e.preventDefault();
            const c = draft.trim().toUpperCase().replace(/USDT$/, "");
            if (c) setCoin(c);
          }}
        >
          <span className="grid h-6 w-6 place-items-center rounded-full bg-tick font-mono text-[10px] font-bold text-canvas">{coin.slice(0, 1)}</span>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value.toUpperCase())}
            list="hm-coins"
            aria-label="Koin"
            className="w-24 bg-transparent px-1 py-1 font-mono text-[13px] font-semibold uppercase outline-none"
          />
          <datalist id="hm-coins">
            {QUICK.map((q) => (
              <option key={q} value={q} />
            ))}
          </datalist>
          <span className="pr-1 font-mono text-[12px] text-fg-dim">{mode === "pair" ? "USDT" : ""}</span>
          {mode === "pair" && (
            <select value={ex} onChange={(e) => setEx(e.target.value)} aria-label="Bursa" className="rounded-lg bg-raised px-2 py-1 text-[12.5px] outline-none">
              {EXCH.map(([id, l]) => (
                <option key={id} value={id}>
                  {l}
                </option>
              ))}
            </select>
          )}
          {mode === "coin" && <span className="rounded-lg bg-raised px-2 py-1 text-[12.5px]">Semua bursa</span>}
        </form>
        <div className="no-scrollbar flex gap-1 overflow-x-auto">
          {QUICK.slice(0, 6).map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                setCoin(q);
                setDraft(q);
              }}
              aria-pressed={coin === q}
              className="rounded-full px-2.5 py-1 font-mono text-[11.5px] text-fg-dim hover:text-fg aria-pressed:bg-raised aria-pressed:text-tick"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="panel flex min-w-0 flex-col" aria-label="Heatmap likuidasi">
          {/* Baris kontrol 1 */}
          <div className="flex flex-wrap items-center gap-2 border-b border-line/70 px-3 py-2">
            <label className="flex items-center gap-2 text-[12px] text-fg-dim">
              Range
              <select value={range} onChange={(e) => setRange(e.target.value)} className="rounded-lg bg-raised px-2 py-1.5 text-[12.5px] font-semibold text-fg outline-none">
                {RANGES.map(([id, l]) => (
                  <option key={id} value={id}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-[12px] text-fg-dim">
              Layout
              <select value={layout} onChange={(e) => setLayout(e.target.value as Layout)} className="rounded-lg bg-raised px-2 py-1.5 text-[12.5px] font-semibold text-fg outline-none">
                <option value="single">Satu chart</option>
                <option value="oi">Chart + open interest</option>
                <option value="profile">Chart + profil level</option>
              </select>
            </label>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <div className={box} role="group" aria-label="Alat">
                <button type="button" aria-pressed={tool === "pan"} onClick={() => setTool("pan")} className={seg} title="Seret untuk menggeser, scroll untuk zoom">
                  ✥ Geser
                </button>
                <button
                  type="button"
                  aria-pressed={tool === "measure"}
                  onClick={() => {
                    setTool("measure");
                    measure.current = null;
                  }}
                  className={seg}
                  title="Seret untuk mengukur jarak harga & waktu"
                >
                  ⬚ Ukur
                </button>
              </div>
              <div className={box}>
                <button type="button" onClick={() => zoom(0.8)} className={seg} aria-label="Perbesar">
                  +
                </button>
                <button type="button" onClick={() => zoom(1.25)} className={seg} aria-label="Perkecil">
                  −
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetView();
                    measure.current = null;
                    schedule();
                  }}
                  className={seg}
                >
                  Reset
                </button>
              </div>
              <span className="flex items-center gap-1.5 rounded-2xl border border-line/40 px-2.5 py-1.5 text-[12px] text-fg-dim">
                <span className={`h-1.5 w-1.5 rounded-full ${loading ? "animate-pulse bg-tick" : data?.stale ? "bg-down" : "bg-up"}`} />
                {data ? `Diperbarui ${fmtTime.format(data.at)}` : "Memuat"}
              </span>
              <button type="button" onClick={() => setNonce((n) => n + 1)} className="btn inline-flex h-8 items-center px-2.5" aria-label="Muat ulang">
                <RefreshCw className="size-3.5" aria-hidden />
              </button>
              <button type="button" onClick={screenshot} className="btn inline-flex h-8 items-center gap-1.5 px-2.5 text-[12px]">
                <Camera className="size-3.5" aria-hidden />
                Screenshot
              </button>
            </div>
          </div>
          {/* Baris kontrol 2 */}
          <div className="relative flex flex-wrap items-center gap-2 border-b border-line/70 px-3 py-2">
            <label className="flex items-center gap-2 text-[12px] text-fg-dim">
              Lensa
              <select value={lens} onChange={(e) => setLens(e.target.value as Lens)} className="rounded-lg bg-raised px-2 py-1.5 text-[12.5px] font-semibold text-fg outline-none">
                <option value="heat">Heat (long + short)</option>
                <option value="long">Long saja</option>
                <option value="short">Short saja</option>
              </select>
            </label>
            <div className="relative">
              <button type="button" onClick={() => setMenu(menu === "colours" ? null : "colours")} className="flex items-center gap-2 rounded-lg bg-raised px-2 py-1.5 text-[12.5px]">
                <span className="text-fg-dim">Warna</span>
                <span className="h-2.5 w-10 rounded-full" style={{ background: gradient }} />
                <span className="font-semibold">{palette}</span>
                <span className="text-fg-dim">{reverse ? "Terbalik" : "Default"}</span>
              </button>
              {menu === "colours" && (
                <div className="absolute top-full left-0 z-30 mt-1 w-56 rounded-2xl border border-line/40 bg-panel p-2 shadow-2xl">
                  {Object.keys(PALETTES).map((p) => {
                    const t = lut(PALETTES[p], reverse);
                    const g = `linear-gradient(90deg, ${Array.from({ length: 6 }, (_, i) => {
                      const k = Math.round((i / 5) * 255) * 3;
                      return `rgb(${t[k]},${t[k + 1]},${t[k + 2]})`;
                    }).join(",")})`;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPalette(p)}
                        className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12.5px] hover:bg-hover ${palette === p ? "bg-raised" : ""}`}
                      >
                        <span className="h-3 w-14 rounded" style={{ background: g }} />
                        {p}
                      </button>
                    );
                  })}
                  <label className="mt-1 flex items-center gap-2 border-t border-line/70 px-2 pt-2 text-[12.5px]">
                    <input type="checkbox" checked={reverse} onChange={(e) => setReverse(e.target.checked)} /> Balik urutan warna
                  </label>
                </div>
              )}
            </div>
            <div className="flex min-w-[300px] flex-1 basis-[440px] items-center gap-2 text-[12px] text-fg-dim">
              Intensitas
              <div className="relative h-6 min-w-[150px] flex-1">
                <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full" style={{ background: gradient }} />
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={intensity[0]}
                  onChange={(e) => setIntensity([Math.min(Number(e.target.value), intensity[1] - 1), intensity[1]])}
                  className="range-thumb absolute inset-0 w-full"
                  aria-label="Batas bawah intensitas"
                />
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={intensity[1]}
                  onChange={(e) => setIntensity([intensity[0], Math.max(Number(e.target.value), intensity[0] + 1)])}
                  className="range-thumb absolute inset-0 w-full"
                  aria-label="Batas atas intensitas"
                />
              </div>
              <span className="font-mono text-[11px] whitespace-nowrap text-fg">
                {compactUsd((intensity[0] / 100) * lensMax)} – {compactUsd((intensity[1] / 100) * lensMax)}
              </span>
            </div>
            <div className="relative">
              <button type="button" onClick={() => setMenu(menu === "display" ? null : "display")} className="btn h-8 text-[12px]">
                ☰ Tampilan
              </button>
              {menu === "display" && (
                <div className="absolute top-full right-0 z-30 mt-1 w-56 rounded-2xl border border-line/40 bg-panel p-2 shadow-2xl">
                  {(
                    [
                      ["candles", "Candle harga"],
                      ["priceLine", "Garis harga sekarang"],
                      ["levels", "Label level kunci"],
                      ["crosshair", "Crosshair & tooltip"],
                      ["grid", "Grid harga"],
                    ] as [keyof Display, string][]
                  ).map(([k, l]) => (
                    <label key={k} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[12.5px] hover:bg-hover">
                      <input type="checkbox" checked={display[k]} onChange={(e) => setDisplay({ ...display, [k]: e.target.checked })} />
                      {l}
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div ref={host} className="relative h-[64dvh] min-h-[440px] touch-none select-none xl:h-[calc(100dvh-340px)]" onClick={() => menu && setMenu(null)}>
            <canvas
              ref={canvas}
              className={`absolute inset-0 ${tool === "measure" ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"}`}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onPointerLeave={onLeave}
              onDoubleClick={() => {
                resetView();
                schedule();
              }}
            />
            {!data && (
              <div className="absolute inset-0 grid place-items-center">
                {error ? (
                  <Notice error>{error}</Notice>
                ) : (
                  <div className="text-center text-fg-dim">
                    <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-tick border-t-transparent" />
                    Menghitung level likuidasi… (pertama kali bisa 10–20 detik)
                  </div>
                )}
              </div>
            )}
          </div>
          <p className="border-t border-line/70 px-3 py-1.5 text-[11px] text-fg-dim">
            Scroll = zoom waktu · Shift+scroll atau seret sumbu harga = zoom harga · klik dua kali = reset. {MODELS.find(([id]) => id === model)?.[2]}
            {data?.failed.length ? ` Tidak terjangkau: ${data.failed.join(", ")}.` : ""}
          </p>
        </section>

        {/* Sidebar */}
        <aside className="flex flex-col gap-3">
          <section className="panel p-4" aria-label="Level likuidasi kunci">
            <div className="flex items-baseline justify-between">
              <h3 className="text-[15px] font-semibold">Level likuidasi kunci</h3>
              <span className="text-[11.5px] text-fg-dim">dari harga</span>
            </div>
            <p className="mt-3 flex items-center gap-2 text-[12px] text-fg-dim">
              <span className="h-1.5 w-1.5 rounded-full bg-down" /> Di atas · likuidasi short
            </p>
            <ul className="mt-1.5 space-y-1.5">
              {(data?.above ?? []).map((l) => (
                <LevelRow key={l.price} l={l} max={maxLevel} color="bg-down" />
              ))}
              {data && !data.above.length && <li className="text-[12px] text-fg-dim">Tidak ada level besar.</li>}
            </ul>
            <p className="mt-4 flex items-center gap-2 text-[12px] text-fg-dim">
              <span className="h-1.5 w-1.5 rounded-full bg-up" /> Di bawah · likuidasi long
            </p>
            <ul className="mt-1.5 space-y-1.5">
              {(data?.below ?? []).map((l) => (
                <LevelRow key={l.price} l={l} max={maxLevel} color="bg-up" />
              ))}
              {data && !data.below.length && <li className="text-[12px] text-fg-dim">Tidak ada level besar.</li>}
            </ul>
          </section>

          <section className="panel p-4" aria-label="Ringkasan pasar">
            <h3 className="text-[15px] font-semibold">Ringkasan pasar</h3>
            <p className="mt-3 text-[12px] text-fg-dim">Total level likuidasi terbuka</p>
            <p className="mt-0.5 font-mono text-[24px] font-semibold">{data ? usd(total) : "–"}</p>
            <div className="mt-3 flex h-1.5 gap-1 overflow-hidden rounded-full">
              <div className="rounded-full bg-up" style={{ width: `${longPct}%` }} />
              <div className="flex-1 rounded-full bg-down" />
            </div>
            <div className="mt-2 flex justify-between text-[12px]">
              <div>
                <p className="flex items-center gap-1.5 text-fg-dim">
                  <span className="h-1.5 w-1.5 rounded-full bg-up" /> Long (di bawah harga)
                </p>
                <p className="font-mono font-semibold">
                  {data ? usd(data.stats.totalLong) : "–"} <span className="text-fg-dim">{longPct.toFixed(0)}%</span>
                </p>
              </div>
              <div className="text-right">
                <p className="flex items-center justify-end gap-1.5 text-fg-dim">
                  <span className="h-1.5 w-1.5 rounded-full bg-down" /> Short (di atas harga)
                </p>
                <p className="font-mono font-semibold">
                  {data ? usd(data.stats.totalShort) : "–"} <span className="text-fg-dim">{(100 - longPct).toFixed(0)}%</span>
                </p>
              </div>
            </div>
            <dl className="mt-4 space-y-2 border-t border-line/70 pt-3 text-[12.5px]">
              <div className="flex justify-between">
                <dt className="text-fg-dim">Terlikuidasi dalam rentang</dt>
                <dd className="font-mono">{data ? usd(data.stats.liqLong + data.stats.liqShort) : "–"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-fg-dim">dari long / short</dt>
                <dd className="font-mono">
                  <span className="text-up">{data ? usd(data.stats.liqLong) : "–"}</span> / <span className="text-down">{data ? usd(data.stats.liqShort) : "–"}</span>
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-fg-dim">Level tunggal terbesar</dt>
                <dd className="font-mono">{data?.stats.largest ? `${usd(data.stats.largest.usd)} @ ${fmtPrice(data.stats.largest.price)}` : "–"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-fg-dim">Langkah harga / periode kolom</dt>
                <dd className="font-mono">{data ? `${fmtPrice(data.step)} / ${tfLabel}` : "–"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-fg-dim">Sumber</dt>
                <dd>{data ? data.exchanges.join(" + ") : "–"}</dd>
              </div>
            </dl>
          </section>
          <p className="px-1 text-[11px] leading-relaxed text-fg-dim">
            Heatmap ini estimasi dari data publik (open interest, volume taker, candle), bukan posisi trader yang sebenarnya. Area terang = banyak posisi akan
            terlikuidasi di harga itu; harga sering tertarik ke area ini. Bukan saran investasi.
          </p>
        </aside>
      </div>
    </div>
  );
}

function LevelRow({ l, max, color }: { l: { price: number; usd: number; pct: number }; max: number; color: string }) {
  return (
    <li className="grid grid-cols-[72px_1fr_auto] items-center gap-3 text-[13px]">
      <span className="font-mono font-semibold">{fmtPrice(l.price)}</span>
      <span className="h-1 overflow-hidden rounded-full bg-raised">
        <span className={`block h-full rounded-full ${color}`} style={{ width: `${(l.usd / max) * 100}%` }} />
      </span>
      <span className="font-mono text-[12px] whitespace-nowrap">
        <b>{compactUsd(l.usd)}</b> <span className="text-fg-dim">{l.pct >= 0 ? "+" : ""}{l.pct.toFixed(2)}%</span>
      </span>
    </li>
  );
}
