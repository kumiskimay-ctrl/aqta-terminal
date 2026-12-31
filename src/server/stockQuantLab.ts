import { cached } from "./cache";
import { sinceClose } from "@/lib/stocks/sessionTtl";
import { loadOhlc } from "./stockOhlc";
import { analyzeVol, type VolAnalysis } from "./quant/vol";
import { evaluate, tradesFromPos, type Metrics } from "./quant/backtest";
import type { BarSeries } from "./quant/data";

/** Lab kuantitatif saham IDX: mesin yang sama dengan tab crypto (GARCH, rezim, backtest), disesuaikan untuk 245 hari bursa/tahun. */
export const IDX_DAYS = 245;
const COST = 0.002; // fee beli 0,15% + jual 0,25% dirata-rata per perubahan posisi, ditambah selip kecil
const OOS_FRACTION = 0.4;

export interface StratResult {
  id: string;
  name: string;
  rule: string;
  signalNow: "beli" | "tunggu";
  full: Metrics;
  oos: Metrics;
}
export interface StockLab {
  code: string;
  at: number;
  bars: number;
  first: number;
  last: number;
  vol: VolAnalysis;
  strategies: StratResult[];
  buyHold: { full: Metrics; oos: Metrics };
  curves: { t: number[]; bh: number[]; [id: string]: number[] };
  oosStart: number;
  trials: number;
  notes: string[];
}

function smaArr(c: number[], n: number): (number | null)[] {
  const out: (number | null)[] = new Array(c.length).fill(null);
  let s = 0;
  for (let i = 0; i < c.length; i++) {
    s += c[i];
    if (i >= n) s -= c[i - n];
    if (i >= n - 1) out[i] = s / n;
  }
  return out;
}

/** posisi[t] dipakai untuk return bar t, sinyal dari bar t-1 (tanpa lookahead). */
function run(c: number[], sig: boolean[]): { r: number[]; pos: number[]; cost: number[]; turn: number[] } {
  const n = c.length;
  const r = new Array(n).fill(0);
  const pos = new Array(n).fill(0);
  const cost = new Array(n).fill(0);
  const turn = new Array(n).fill(0);
  for (let t = 1; t < n; t++) {
    pos[t] = sig[t - 1] ? 1 : 0;
    const dp = Math.abs(pos[t] - pos[t - 1]);
    turn[t] = dp;
    cost[t] = dp * COST;
    r[t] = pos[t] * (c[t] / c[t - 1] - 1) - cost[t];
  }
  return { r, pos, cost, turn };
}
function down<T>(a: T[], k = 260): T[] {
  if (a.length <= k) return a;
  const out: T[] = [];
  for (let i = 0; i < k; i++) out.push(a[Math.round((i * (a.length - 1)) / (k - 1))]);
  return out;
}
const eqOf = (r: number[]) => r.reduce<number[]>((a, x, i) => (a.push(i ? a[i - 1] * (1 + x) : 1), a), []);

export function computeLab(code: string, t: number[], o: number[], h: number[], l: number[], c: number[], v: number[]): StockLab {
  const n = c.length;
  const s: BarSeries = { t: t.map((x) => x * 1000), o, h, l, c, qv: v.map((x, i) => x * c[i]), tqv: null, prov: { source: "Yahoo Finance", symbol: code, interval: "1d", first: t[0] * 1000, last: t[n - 1] * 1000, bars: n, gaps: 0, fetchedAt: Date.now(), kind: "historis-terbatas" } };
  const raw = analyzeVol(s);
  const k = Math.sqrt(IDX_DAYS / 365); // analyzeVol memakai 365 hari/tahun
  const vol: VolAnalysis = {
    ...raw,
    forecast: { d1: raw.forecast.d1 * k, d5: raw.forecast.d5 * k, d10: raw.forecast.d10 * k, d30: raw.forecast.d30 * k },
    realized: { v7: raw.realized.v7 * k, v30: raw.realized.v30 * k, v90: raw.realized.v90 * k },
    targeting: [0.1, 0.2, 0.3].map((tv) => ({ targetVol: tv, leverage: Math.min(3, tv / (raw.forecast.d5 * k)) })),
  };
  const s50 = smaArr(c, 50);
  const s200 = smaArr(c, 200);
  const defs: { id: string; name: string; rule: string; sig: boolean[] }[] = [
    { id: "sma", name: "Tren SMA50/200", rule: "Beli saat SMA50 di atas SMA200, selain itu tunggu (tanpa short).", sig: c.map((_, i) => s50[i] != null && s200[i] != null && (s50[i] as number) > (s200[i] as number)) },
    { id: "mom", name: "Momentum 6 bulan", rule: "Beli saat return 126 hari terakhir positif, selain itu tunggu.", sig: c.map((x, i) => i >= 126 && x > c[i - 126]) },
    { id: "brk", name: "Breakout 100 hari", rule: "Beli saat penutupan menembus tertinggi 100 hari, keluar saat turun di bawah SMA50.", sig: [] },
  ];
  // breakout dengan keadaan
  let inPos = false;
  defs[2].sig = c.map((x, i) => {
    if (i < 100) return false;
    const hi = Math.max(...c.slice(i - 100, i));
    if (!inPos && x > hi) inPos = true;
    else if (inPos && s50[i] != null && x < (s50[i] as number)) inPos = false;
    return inPos;
  });
  const split = Math.floor(n * (1 - OOS_FRACTION));
  const evalSeg = (r: number[], pos: number[], cost: number[], turn: number[], from: number): Metrics => {
    const rr = r.slice(from);
    const pp = pos.slice(from);
    return evaluate(rr, IDX_DAYS, tradesFromPos(pp, rr), { exposure: pp, costs: cost.slice(from), turnover: turn.slice(from) });
  };
  const strategies: StratResult[] = [];
  const curves: StockLab["curves"] = { t: down(t), bh: [] };
  const bhR = c.map((x, i) => (i ? x / c[i - 1] - 1 : 0));
  curves.bh = down(eqOf(bhR));
  for (const d of defs) {
    const x = run(c, d.sig);
    strategies.push({ id: d.id, name: d.name, rule: d.rule, signalNow: d.sig[n - 1] ? "beli" : "tunggu", full: evalSeg(x.r, x.pos, x.cost, x.turn, 0), oos: evalSeg(x.r, x.pos, x.cost, x.turn, split) });
    curves[d.id] = down(eqOf(x.r));
  }
  const ones = new Array(n).fill(1);
  const zero = new Array(n).fill(0);
  const buyHold = { full: evaluate(bhR, IDX_DAYS, [], { exposure: ones, turnover: zero, costs: zero }), oos: evaluate(bhR.slice(split), IDX_DAYS, [], { exposure: ones, turnover: zero, costs: zero }) };
  const notes = [
    `Aturan ditetapkan di awal (bukan hasil pencarian parameter); ${defs.length} strategi diuji sehingga risiko kebetulan tetap ada.`,
    `Biaya ${(COST * 100).toFixed(1)}% per perubahan posisi (fee beli ±0,15%, jual ±0,25%, plus selip). Long-only karena short saham tidak umum di IDX.`,
    `Periode "luar sampel" = ${Math.round(OOS_FRACTION * 100)}% data terakhir. Karena aturan tidak dioptimalkan, ini sekadar sub-periode, bukan jaminan.`,
    n < 400 ? `Riwayat hanya ${n} hari bursa, jadi metrik tidak stabil.` : "",
    "Sumber harga: Yahoo Finance (tidak resmi, belum tentu disesuaikan seluruh aksi korporasi).",
  ].filter(Boolean);
  return { code, at: Date.now(), bars: n, first: t[0] * 1000, last: t[n - 1] * 1000, vol, strategies, buyHold, curves, oosStart: t[split] * 1000, trials: defs.length, notes };
}

export function loadLab(code: string) {
  return cached(`stocklab:${code}`, sinceClose(), async () => {
    const r = await loadOhlc(code, "1D");
    const b = r.value;
    if (b.length < 150) throw new Error(`riwayat harga hanya ${b.length} hari bursa (butuh minimal 150)`);
    return computeLab(code, b.map((x) => x.time), b.map((x) => x.open), b.map((x) => x.high), b.map((x) => x.low), b.map((x) => x.close), b.map((x) => x.volume));
  });
}
