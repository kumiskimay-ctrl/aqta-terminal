import { buildIntel, type IntelOut } from "@/lib/intel";
import { sectorStats } from "@/lib/stocks/market";
import { cached } from "./cache";
import { fearGreedLatest } from "./fearGreed";
import { loadIdx } from "./idxData";
import { loadMarkets } from "./markets";
import { binanceAll } from "./derivs";
import { loadBars } from "./stockHistory";

/** Simbol harian (Yahoo Finance, tidak resmi). Seri yang gagal dimuat dilewati dan ditampilkan sebagai "tidak ada" di kualitas data. */
const SYMS = { btc: "BTC-USD", ihsg: "^JKSE", spx: "^GSPC", dxy: "DX-Y.NYB", gold: "GC=F", vix: "^VIX", us10y: "^TNX", usdidr: "IDR=X" } as const;

export async function loadIntel(): Promise<{ value: IntelOut; at: number; stale: boolean }> {
  return cached("intel:v2", 300_000, async () => {
    const keys = Object.keys(SYMS) as (keyof typeof SYMS)[];
    const [bars, mk, idx, fng, dv] = await Promise.all([
      Promise.allSettled(keys.map((k) => loadBars(SYMS[k]))),
      loadMarkets().then((v) => v, () => null),
      loadIdx().then((v) => v, () => null),
      fearGreedLatest().then((v) => v, () => null),
      binanceAll().then((rows) => {
        const top = rows.filter((r) => r.funding != null && (r.oiUsd ?? 0) > 0).sort((a, b) => b.oiUsd! - a.oiUsd!).slice(0, 30).map((r) => r.funding!).sort((a, b) => a - b);
        return top.length >= 10 ? { fundingMedian: top[top.length >> 1], coins: top.length, at: Date.now() } : null;
      }, () => null),
    ]);
    const series: Record<string, { t: number[]; close: number[] }> = {};
    bars.forEach((r, n) => { if (r.status === "fulfilled") series[keys[n]] = { t: r.value.value.t, close: r.value.value.close }; });
    const now = Date.now();
    return buildIntel({
      now,
      series,
      crypto: mk ? { rows: mk.map((c) => ({ ch24h: c.ch24h, ch7d: c.ch7d, ch30d: c.ch30d ?? null, volume: c.volume, rank: c.rank, symbol: c.symbol })), at: now } : null,
      fng: fng ? { value: fng.value, label: fng.label } : null,
      derivs: dv,
      idx: idx ? { rows: idx.value.map((r) => ({ ch: r.ch, value: r.value, sector: r.sector })), at: idx.at, sectors: sectorStats(idx.value).map((s) => ({ sector: s.sector, phase: s.phase, rs: s.rs, m1: s.m1 })) } : null,
    });
  });
}
