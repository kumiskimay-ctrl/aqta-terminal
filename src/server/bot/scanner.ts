/**
 * Pemindai multi-koin multi-waktu. Murni (tanpa I/O) dan causal: hanya lilin yang sudah tutup.
 * PERINGATAN: skor ini aturan teknikal yang belum diuji pada data lama. Skor BUKAN peluang menang.
 */
import { logReturns, mean, std } from "@/server/quant/math";
import type { Config } from "./config";
import { atr, type Bar, type Decision, type Market } from "./strategy";

export const SCAN_TFS = ["5m", "15m", "1h", "4h", "1d"] as const;
export type ScanTf = (typeof SCAN_TFS)[number];
const WEIGHT: Record<ScanTf, number> = { "5m": 0.08, "15m": 0.12, "1h": 0.35, "4h": 0.25, "1d": 0.2 };
export const ENTRY_SCORE = 0.45;
export const MIN_NET_R = 1.5;
const MIN_SCAN_BARS = 60;

export function ema(x: number[], n: number): number[] {
  const k = 2 / (n + 1), out = [x[0]];
  for (let i = 1; i < x.length; i++) out.push(out[i - 1] + k * (x[i] - out[i - 1]));
  return out;
}
export function rsi(c: number[], n = 14): number {
  let up = 0, down = 0;
  for (let i = 1; i < c.length; i++) {
    const d = c[i] - c[i - 1], k = i <= n ? i : n;
    up += (Math.max(d, 0) - up) / k;
    down += (Math.max(-d, 0) - down) / k;
  }
  return up + down === 0 ? 50 : (100 * up) / (up + down);
}
/** histogram MACD 12/26/9 */
export function macdHist(c: number[]): number {
  const a = ema(c, 12), b = ema(c, 26), line = a.map((v, i) => v - b[i]);
  return line[line.length - 1] - ema(line, 9)[line.length - 1];
}

/** Titik ayun: lebih tinggi/rendah dari `w` lilin di kiri dan kanannya (baru sah sesudah `w` lilin berlalu). */
export function swings(bars: Bar[], w = 3) {
  const high: number[] = [], low: number[] = [];
  for (let i = w; i < bars.length - w; i++) {
    let h = true, l = true;
    for (let j = i - w; j <= i + w; j++) {
      if (j === i) continue;
      // puncak yang sama tinggi dihitung sekali (yang pertama), bukan dibuang keduanya
      if (j < i ? bars[j].h >= bars[i].h : bars[j].h > bars[i].h) h = false;
      if (j < i ? bars[j].l <= bars[i].l : bars[j].l < bars[i].l) l = false;
    }
    if (h) high.push(bars[i].h);
    if (l) low.push(bars[i].l);
  }
  return { high, low };
}
export interface Structure { trend: -1 | 0 | 1; bos: -1 | 0 | 1; choch: -1 | 0 | 1; sweep: -1 | 0 | 1 }
/** BOS = tembus ayunan searah struktur; CHOCH = tembus melawan struktur; sweep = ekor menembus lalu ditutup kembali. */
export function structure(bars: Bar[]): Structure {
  const { high, low } = swings(bars), out: Structure = { trend: 0, bos: 0, choch: 0, sweep: 0 };
  if (high.length < 2 || low.length < 2) return out;
  const [h0, h1] = high.slice(-2), [l0, l1] = low.slice(-2), last = bars[bars.length - 1];
  out.trend = h1 > h0 && l1 > l0 ? 1 : h1 < h0 && l1 < l0 ? -1 : 0;
  const broke = last.c > h1 ? 1 : last.c < l1 ? -1 : 0;
  if (broke !== 0) {
    if (out.trend === -broke) out.choch = broke;
    else out.bos = broke;
  }
  // sapuan likuiditas: ke bawah lalu kembali = tanda naik (+1), dan sebaliknya
  if (last.l < l1 && last.c > l1) out.sweep = 1;
  else if (last.h > h1 && last.c < h1) out.sweep = -1;
  return out;
}

export interface TfView { score: number; trend: -1 | 0 | 1; rsi: number; macd: -1 | 0 | 1; structure: Structure; volume: number; flow: number }
/** Satu kerangka waktu diringkas menjadi skor -1..1. */
export function view(bars: Bar[]): TfView | null {
  if (bars.length < MIN_SCAN_BARS) return null;
  const c = bars.map((b) => b.c), last = c[c.length - 1];
  const e20 = ema(c, 20).at(-1)!, e50 = ema(c, 50).at(-1)!, e200 = c.length >= 200 ? ema(c, 200).at(-1)! : null;
  const trend = last > e20 && e20 > e50 && (e200 === null || last > e200) ? 1 : last < e20 && e20 < e50 && (e200 === null || last < e200) ? -1 : 0;
  const r = rsi(c), m = Math.sign(macdHist(c)) as -1 | 0 | 1, s = structure(bars);
  const recent = bars.slice(-10), vol = recent.reduce((a, b) => a + b.v, 0), normal = mean(bars.slice(-60, -10).map((b) => b.v)) * 10;
  const flow = vol > 0 ? recent.reduce((a, b) => a + b.tb, 0) / vol - 0.5 : 0;
  const volume = normal > 0 ? vol / normal : 1;
  // RSI terlalu tinggi/rendah = sudah jauh berjalan, tidak ditambah nilainya
  const momentum = r > 75 ? -0.3 : r < 25 ? 0.3 : r > 55 ? 1 : r < 45 ? -1 : 0;
  const breakout = s.choch || s.bos;
  const raw = 0.3 * trend + 0.12 * momentum + 0.15 * m + 0.18 * s.trend + 0.12 * breakout + 0.06 * s.sweep + 0.07 * Math.max(-1, Math.min(1, flow / 0.03));
  // volume sepi mengurangi keyakinan
  const score = Math.max(-1, Math.min(1, raw * Math.min(1.15, 0.7 + 0.3 * volume)));
  return { score, trend, rsi: r, macd: m, structure: s, volume, flow };
}

export interface Extra { funding: number; oiChange?: number; bookImbalance?: number; spread?: number }
export interface Opportunity {
  coin: string; price: number; atr: number; score: number; side: "LONG" | "SHORT" | null;
  /** hasil bersih bila kena target dibagi rugi bersih bila kena stop (sesudah fee, selisih harga, funding) */
  netR: number; rank: number; funding: number; oiChange: number | null; imbalance: number | null; volume24h: number;
  tf: Partial<Record<ScanTf, number>>; tags: string[]; why: string; liq: number; vol: number;
  /** perkiraan hasil bersih bila kena target, dan rugi bersih bila kena stop (porsi harga) */
  gain: number; loss: number;
}

/** Kelayakan dari skor: arah, biaya, kerangka besar, gejolak, selisih. Dipakai pemindai langsung dan riset. */
export function judge(score: number, atrNow: number, price: number, higher: { "4h"?: number; "1d"?: number }, funding: number, spread: number | undefined, cfg: Config, entry = ENTRY_SCORE) {
  const side = score >= entry ? "LONG" as const : score <= -entry ? "SHORT" as const : null;
  const s = side === "SHORT" || score < 0 ? -1 : 1;
  const cost = 2 * (cfg.feeRate + cfg.slippage) + (spread ?? 0) + Math.max(0, funding * s) * 3; // perkiraan 3 periode funding
  const stop = (cfg.stopAtr * atrNow) / price;
  const gain = cfg.takeProfitR * stop - cost, loss = stop + cost, netR = gain / loss;
  const against = (["4h", "1d"] as const).find((t) => (higher[t] ?? 0) * s < -0.15);
  const why = !side ? "sinyal belum cukup kuat" : against ? `berlawanan dengan ${against}` : netR < MIN_NET_R ? "peluang tidak menutup biaya" : atrNow / price > 0.08 ? "terlalu liar" : spread !== undefined && spread > 0.003 ? "selisih jual-beli terlalu lebar" : "layak";
  return { side: why === "layak" ? side : null, netR, gain, loss, why };
}

export function analyze(coin: string, bars: Partial<Record<ScanTf, Bar[]>>, extra: Extra, cfg: Config, volume24h: number, ready: Partial<Record<ScanTf, TfView | null>> = {}): Opportunity | null {
  const main = bars["1h"];
  if (!main || main.length < MIN_SCAN_BARS) return null;
  const views = Object.fromEntries(SCAN_TFS.flatMap((tf) => { const v = tf in ready ? ready[tf] : bars[tf] && view(bars[tf]!); return v ? [[tf, v]] : []; })) as Partial<Record<ScanTf, TfView>>;
  const used = Object.keys(views) as ScanTf[], total = used.reduce((a, t) => a + WEIGHT[t], 0);
  let score = used.reduce((a, t) => a + WEIGHT[t] * views[t]!.score, 0) / total;
  const dir = Math.sign(score), price = main[main.length - 1].c, a = atr(main, cfg.atrWindow);
  if (!(price > 0) || !(a > 0) || !Number.isFinite(score)) return null; // data rusak tidak dinilai
  // minat terbuka naik searah = uang baru masuk; buku order dan funding ramai ikut menimbang
  if (extra.oiChange !== undefined && Math.abs(extra.oiChange) > 0.02) score += dir * (extra.oiChange > 0 ? 0.05 : -0.05);
  if (extra.bookImbalance !== undefined) score += 0.05 * Math.max(-1, Math.min(1, extra.bookImbalance / 0.2));
  if (extra.funding * dir > 0.0005) score -= dir * 0.08;
  score = Math.max(-1, Math.min(1, score));

  const verdict = judge(score, a, price, { "4h": views["4h"]?.score, "1d": views["1d"]?.score }, extra.funding, extra.spread, cfg);
  const m = views["1h"]!, tags = [
    m.trend > 0 ? "EMA naik" : m.trend < 0 ? "EMA turun" : "", `RSI ${Math.round(m.rsi)}`, m.macd > 0 ? "MACD+" : m.macd < 0 ? "MACD−" : "",
    m.structure.bos ? `BOS ${m.structure.bos > 0 ? "atas" : "bawah"}` : "", m.structure.choch ? `CHOCH ${m.structure.choch > 0 ? "atas" : "bawah"}` : "",
    m.structure.sweep ? `sapu ${m.structure.sweep > 0 ? "bawah" : "atas"}` : "", m.volume > 1.5 ? "volume naik" : "",
  ].filter(Boolean);
  const rets = logReturns(main.slice(-101).map((b) => b.c)).filter(Number.isFinite);
  return {
    coin, price, atr: a, score, ...verdict, rank: Math.abs(score) * Math.max(0, verdict.netR),
    funding: extra.funding, oiChange: extra.oiChange ?? null, imbalance: extra.bookImbalance ?? null, volume24h,
    tf: Object.fromEntries(used.map((t) => [t, Number(views[t]!.score.toFixed(2))])), tags,
    liq: mean(main.slice(-30).map((b) => b.v)), vol: rets.length > 1 ? std(rets) : 0,
  };
}

/** Korelasi return 1 jam antar dua koin, dari lilin yang waktunya sama. */
export function correlation(a: Bar[], b: Bar[]): number | null {
  const other = new Map(b.map((x) => [x.t, x.c]));
  const pairs = a.slice(-101).filter((x) => other.has(x.t)).map((x) => [x.c, other.get(x.t)!]);
  if (pairs.length < 30) return null;
  const x = logReturns(pairs.map((p) => p[0])), y = logReturns(pairs.map((p) => p[1]));
  const mx = mean(x), my = mean(y), sx = std(x), sy = std(y);
  return sx > 0 && sy > 0 ? x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0) / ((x.length - 1) * sx * sy) : null;
}

/** Ubah hasil pindai menjadi keputusan untuk mesin: posisi dijaga/ditutup, sisanya diurutkan dari peluang terbaik. */
export function decisionsFrom(list: Opportunity[], market: Market, held: Record<string, number>, corr: Record<string, Record<string, number>> = {}): Decision[] {
  return [...list].sort((a, b) => b.rank - a.rank).flatMap((o): Decision[] => {
    const base = { coin: o.coin, atr: o.atr, price: o.price, rank: o.rank, liq: o.liq, vol: o.vol, corr: corr[o.coin] };
    const h = held[o.coin] ?? 0;
    if (h) return [o.score * h < -0.2 ? { ...base, action: "EXIT", why: "sinyal berbalik" } : { ...base, action: "HOLD", why: "sinyal belum berbalik" }];
    if (!o.side) return [];
    // koin lain hampir selalu mengikuti BTC: tidak melawan arah pasar
    if ((o.side === "LONG" && market.regime === "turun") || (o.side === "SHORT" && market.regime === "naik")) return [];
    return [{ ...base, action: o.side, why: `skor ${Math.round(o.score * 100)}, ${o.tags.slice(0, 3).join(", ")}` }];
  });
}
