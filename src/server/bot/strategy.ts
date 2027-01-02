/**
 * Mesin keputusan tunggal. Murni (tanpa I/O) dan causal: hanya bar sampai hari ini.
 * Faktor dikelompokkan agar yang berkorelasi tidak dihitung dua kali: tren (momentum + Kalman), kekuatan relatif, aliran order.
 */
import { fitHmm2 } from "@/server/quant/hmm";
import { kalmanTrend } from "@/server/quant/kalman";
import { stressScale } from "@/server/quant/risk";
import { ewmaVol, logReturns, mean, std } from "@/server/quant/math";
import type { Config } from "./config";

/** v = volume dalam USDT, tb = bagian volume pembelian agresif (USDT) */
export interface Bar { t: number; o: number; h: number; l: number; c: number; v: number; tb: number }
export type Regime = "naik" | "datar" | "turun";
export type Action = "LONG" | "SHORT" | "HOLD" | "WAIT" | "EXIT";
export interface Decision { coin: string; action: Action; why: string; rank: number; atr: number; price: number; liq?: number; /** simpangan return per lilin */ vol?: number; /** korelasi dengan koin yang sedang dipegang */ corr?: Record<string, number> }
export interface Market { regime: Regime; pStress: number; scale: number }

export const MIN_BARS = 130;

export function atr(bars: Bar[], w: number) {
  let s = 0;
  for (let i = bars.length - w; i < bars.length; i++) {
    const b = bars[i], pc = bars[i - 1].c;
    s += Math.max(b.h - b.l, Math.abs(b.h - pc), Math.abs(b.l - pc));
  }
  return s / w;
}

const hmmCache = new Map<string, number>();
/** Keadaan pasar dibaca dari BTC. */
export function readMarket(btc: Bar[]): Market {
  const c = btc.map((b) => b.c), last = c[c.length - 1];
  const sma = mean(c.slice(-100)), mom = last / c[c.length - 31] - 1;
  const regime: Regime = last > sma && mom > 0 ? "naik" : last < sma && mom < 0 ? "turun" : "datar";
  // pada lilin pendek, HMM dihitung sekali sehari dari data sampai kemarin: hasil sama di uji maupun saat jalan
  let end = btc.length;
  const DAY = 86_400_000, today = Math.floor(btc[end - 1].t / DAY);
  if (btc[end - 1].t - btc[end - 2].t < DAY) while (end > 1 && Math.floor(btc[end - 1].t / DAY) === today) end--;
  const key = `${btc[end - 1].t}:${btc[end - 1].c}:${btc.length}`;
  let pStress = hmmCache.get(key);
  if (pStress === undefined) {
    const fit = fitHmm2(logReturns(c.slice(Math.max(0, end - 501), end)).filter((v) => Number.isFinite(v)));
    pStress = fit?.supported ? fit.pStressNow : 0;
    if (hmmCache.size > 20_000) hmmCache.clear(); // uji ulang varian memakai hasil yang sama
    hmmCache.set(key, pStress);
  }
  return { regime, pStress, scale: stressScale(pStress) };
}

function factors(bars: Bar[], cfg: Config) {
  const c = bars.map((b) => b.c), last = c[c.length - 1];
  const dirs = cfg.lookbacks.map((L) => Math.sign(last - c[c.length - 1 - L]));
  const momentum = dirs.every((d) => d === 1) ? 1 : dirs.every((d) => d === -1) ? -1 : 0;
  const window = c.slice(-200), logp = window.map(Math.log);
  const k = kalmanTrend(logp, ewmaVol(logReturns(window), 0.94));
  const z = k.z[k.z.length - 1];
  const kal = z > 1 ? 1 : z < -1 ? -1 : 0;
  const trend = momentum !== 0 && kal !== -momentum ? momentum : 0;
  const recent = bars.slice(-10);
  const vol = recent.reduce((a, b) => a + b.v, 0);
  const imb = vol > 0 ? recent.reduce((a, b) => a + b.tb, 0) / vol - 0.5 : 0;
  const flow = imb > 0.01 ? 1 : imb < -0.01 ? -1 : 0;
  const r = logReturns(window).filter(Number.isFinite);
  const sd = std(r.slice(-60));
  const dip = sd > 0 ? Math.log(last / c[c.length - 6]) / (sd * Math.sqrt(5)) : 0;
  return { trend, flow, ret28: last / c[c.length - 29] - 1, dip, aboveSma: last > mean(c.slice(-100)) };
}

/** Koin teramai dalam 30 lilin terakhir. Dihitung dari bar yang sudah ada, jadi tidak memakai pengetahuan masa depan soal volume. */
export function selectUniverse(data: Record<string, Bar[]>, t: number, cfg: Config): string[] {
  return Object.keys(data)
    .filter((k) => data[k].length >= MIN_BARS && data[k][data[k].length - 1].t === t)
    .map((k) => ({ k, v: data[k].slice(-30).reduce((a, b) => a + b.v, 0) }))
    .sort((a, b) => b.v - a.v || a.k.localeCompare(b.k))
    .slice(0, cfg.universe)
    .map((x) => x.k);
}

/** Satu keputusan per koin. `held` = arah posisi sekarang (+1, -1). */
export function decide(data: Record<string, Bar[]>, t: number, cfg: Config, held: Record<string, number>): { market: Market; decisions: Decision[] } {
  const btc = data.BTC;
  if (!btc || btc.length < MIN_BARS || btc[btc.length - 1].t !== t) return { market: { regime: "datar", pStress: 0, scale: 1 }, decisions: [] };
  const market = readMarket(btc);
  const uni = new Set([...selectUniverse(data, t, cfg), ...Object.keys(held).filter((k) => data[k]?.length >= MIN_BARS && data[k][data[k].length - 1].t === t)]);
  const f = [...uni].map((coin) => ({ coin, ...factors(data[coin], cfg) }));
  const order = [...f].sort((a, b) => b.ret28 - a.ret28).map((x) => x.coin);
  const third = Math.max(1, Math.floor(order.length / 3));
  const decisions = f.map((x): Decision => {
    const pos = order.indexOf(x.coin);
    const strength = order.length < 3 ? 0 : pos < third ? 1 : pos >= order.length - third ? -1 : 0;
    const bars = data[x.coin];
    const base = { coin: x.coin, atr: atr(bars, cfg.atrWindow), price: bars[bars.length - 1].c, rank: x.ret28, liq: mean(bars.slice(-30).map((b) => b.v)), vol: std(logReturns(bars.slice(-101).map((b) => b.c)).filter(Number.isFinite)) };
    const h = held[x.coin] ?? 0;
    if (h > 0) return x.trend < 0 || market.regime === "turun" ? { ...base, action: "EXIT", why: x.trend < 0 ? "tren berbalik" : "pasar turun" } : { ...base, action: "HOLD", why: "tren masih utuh" };
    if (h < 0) return x.trend > 0 || market.regime === "naik" ? { ...base, action: "EXIT", why: "tren berbalik" } : { ...base, action: "HOLD", why: "tren masih utuh" };
    // kurang dari 3 koin: peringkat kekuatan tidak ada artinya, jadi tidak disyaratkan
    const confirmed = order.length < 3 ? x.flow >= 0 : (strength > 0 || x.flow > 0) && strength >= 0 && x.flow >= 0;
    if (market.regime !== "turun" && x.trend > 0 && confirmed) return { ...base, action: "LONG", why: "tren naik terkonfirmasi" };
    if (market.regime === "datar" && x.aboveSma && x.dip < -2 && x.trend >= 0) return { ...base, action: "LONG", why: "turun sesaat di tren naik" };
    if (cfg.allowShort && market.regime === "turun" && x.trend < 0 && (strength < 0 || x.flow < 0) && strength <= 0 && x.flow <= 0) return { ...base, action: "SHORT", why: "tren turun terkonfirmasi", rank: -x.ret28 };
    return { ...base, action: "WAIT", why: market.regime === "turun" ? "pasar turun, simpan uang" : "belum ada peluang jelas" };
  });
  return { market, decisions: decisions.sort((a, b) => b.rank - a.rank) };
}
