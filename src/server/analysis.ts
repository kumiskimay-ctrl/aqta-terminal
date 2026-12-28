import { okxCandles } from "./okxSeries";
import { stopFillPrice } from "@/lib/stopFill";
import { getJson } from "./cache";
import { adx, derivFactors, derivScore, relVolume, rsiDivergence, squeeze, type ExtraFactor } from "@/lib/techExtra";

/**
 * Mesin analisis AQTA: candle (Binance Futures → OKX cadangan), indikator, struktur pasar,
 * konsep Smart Money sederhana, skor multi-timeframe, dan backtest. Semua deterministik dan
 * dihitung dari data pasar nyata; tidak ada angka karangan.
 */

export type TfId = "15m" | "1h" | "4h" | "1d";
export const ANALYSIS_TFS: { id: TfId; weight: number; okx: "15m" | "1H" | "4H" | "1D" }[] = [
  { id: "15m", weight: 1, okx: "15m" },
  { id: "1h", weight: 2, okx: "1H" },
  { id: "4h", weight: 3, okx: "4H" },
  { id: "1d", weight: 2, okx: "1D" },
];
const OKX_BAR: Record<string, "15m" | "1H" | "4H" | "1D"> = { "15m": "15m", "1h": "1H", "4h": "4H", "1d": "1D" };

export interface Bar {
  t: number; // detik
  o: number;
  h: number;
  l: number;
  c: number;
  /** volume quote (USD) */
  v: number;
  /** volume taker-beli quote; null bila sumber tidak menyediakan */
  tb: number | null;
}
export interface CandleSet {
  bars: Bar[];
  source: "Binance Futures" | "OKX";
}

const num = (x: unknown) => Number(x);

/** Candle perpetual USDT. Binance dulu (ada taker buy), OKX bila pair/region gagal. */
export async function fetchCandles(coin: string, tf: TfId, limit = 300): Promise<CandleSet> {
  const base = coin.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/USDT$/, "");
  for (const sym of [`${base}USDT`, `1000${base}USDT`]) {
    try {
      const rows = await getJson<unknown[][]>(`https://fapi.binance.com/fapi/v1/klines?symbol=${sym}&interval=${tf}&limit=${Math.min(limit, 1000)}`);
      if (rows.length >= Math.min(limit, 50)) {
        return {
          source: "Binance Futures",
          bars: rows.map((r) => ({ t: num(r[0]) / 1000, o: num(r[1]), h: num(r[2]), l: num(r[3]), c: num(r[4]), v: num(r[7]), tb: num(r[10]) })),
        };
      }
    } catch {
      /* coba berikutnya */
    }
  }
  const pages = Math.min(Math.ceil(limit / 100), 10);
  const rows = await okxCandles(base, OKX_BAR[tf], pages);
  if (rows.length < Math.min(limit, 50)) throw new Error(`Data candle ${base} tidak tersedia di Binance maupun OKX`);
  return { source: "OKX", bars: rows.slice(-limit).map((r) => ({ t: r.time, o: r.open, h: r.high, l: r.low, c: r.close, v: r.volume, tb: null })) };
}

/* ---------------- indikator ---------------- */
export function ema(v: number[], p: number): number[] {
  const k = 2 / (p + 1);
  const out: number[] = [];
  v.forEach((x, i) => out.push(i ? x * k + out[i - 1] * (1 - k) : x));
  return out;
}
export function rsiSeries(c: number[], p = 14): number[] {
  const out: number[] = new Array(c.length).fill(50);
  if (c.length <= p) return out;
  let g = 0;
  let l = 0;
  for (let i = 1; i <= p; i++) {
    const d = c[i] - c[i - 1];
    if (d >= 0) g += d;
    else l -= d;
  }
  g /= p;
  l /= p;
  out[p] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  for (let i = p + 1; i < c.length; i++) {
    const d = c[i] - c[i - 1];
    g = (g * (p - 1) + Math.max(d, 0)) / p;
    l = (l * (p - 1) + Math.max(-d, 0)) / p;
    out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  }
  return out;
}
export function atrSeries(k: Bar[], p = 14): number[] {
  const tr = k.map((x, i) => (i ? Math.max(x.h - x.l, Math.abs(x.h - k[i - 1].c), Math.abs(x.l - k[i - 1].c)) : x.h - x.l));
  const out: number[] = new Array(k.length).fill(tr[0] ?? 0);
  if (k.length <= p) return out;
  let a = tr.slice(1, p + 1).reduce((s, x) => s + x, 0) / p;
  out[p] = a;
  for (let i = p + 1; i < tr.length; i++) {
    a = (a * (p - 1) + tr[i]) / p;
    out[i] = a;
  }
  return out;
}
function macdHist(c: number[]): number {
  const e12 = ema(c, 12);
  const e26 = ema(c, 26);
  const m = e12.map((x, i) => x - e26[i]);
  const s = ema(m, 9);
  return m[m.length - 1] - s[s.length - 1];
}
export function swings(k: Bar[], n = 3) {
  const highs: { i: number; p: number }[] = [];
  const lows: { i: number; p: number }[] = [];
  for (let i = n; i < k.length - n; i++) {
    let hi = true;
    let lo = true;
    for (let j = 1; j <= n; j++) {
      if (k[i].h <= k[i - j].h || k[i].h <= k[i + j].h) hi = false;
      if (k[i].l >= k[i - j].l || k[i].l >= k[i + j].l) lo = false;
    }
    if (hi) highs.push({ i, p: k[i].h });
    if (lo) lows.push({ i, p: k[i].l });
  }
  return { highs, lows };
}

export interface TfResult {
  tf: TfId;
  score: number; // -10..+10
  price: number;
  rsi: number;
  atr: number;
  ema50: number;
  swingHigh: number | null;
  swingLow: number | null;
  supports: number[];
  resistances: number[];
  notes: string[];
  takerBuy: number | null;
  adx: number | null;
  relVol: number | null;
  squeezePct: number | null;
  source: string;
}

/** Analisis satu timeframe memakai candle yang sudah tutup (candle terakhir yang masih berjalan dibuang). */
export function analyzeTf(tf: TfId, set: CandleSet): TfResult {
  const k = set.bars.slice(0, -1);
  const c = k.map((x) => x.c);
  const n = c.length - 1;
  const price = set.bars[set.bars.length - 1].c;
  const e20 = ema(c, 20)[n];
  const e50 = ema(c, 50)[n];
  const e200 = ema(c, 200)[n];
  const rsi = rsiSeries(c)[n];
  const atr = atrSeries(k)[n];
  const mh = macdHist(c);
  const notes: string[] = [];
  let score = 0;

  if (e20 > e50 && e50 > e200) {
    score += 2;
    notes.push("EMA 20 > 50 > 200: tren naik");
  } else if (e20 < e50 && e50 < e200) {
    score -= 2;
    notes.push("EMA 20 < 50 < 200: tren turun");
  } else notes.push("EMA campur: tren belum jelas");

  if (price > e200) score += 1;
  else score -= 1;
  notes.push(`Harga ${price > e200 ? "di atas" : "di bawah"} EMA200`);

  if (rsi > 55) {
    score += 1;
    notes.push(`RSI ${rsi.toFixed(0)}: momentum naik`);
  } else if (rsi < 45) {
    score -= 1;
    notes.push(`RSI ${rsi.toFixed(0)}: momentum turun`);
  } else notes.push(`RSI ${rsi.toFixed(0)}: netral`);
  if (rsi > 75) notes.push("RSI jenuh beli: rawan koreksi");
  if (rsi < 25) notes.push("RSI jenuh jual: rawan pantulan");

  if (mh > 0) {
    score += 1;
    notes.push("MACD histogram positif");
  } else {
    score -= 1;
    notes.push("MACD histogram negatif");
  }

  const { highs, lows } = swings(k, 3);
  const sh = highs.length ? highs[highs.length - 1].p : null;
  const sl = lows.length ? lows[lows.length - 1].p : null;
  if (highs.length >= 2 && lows.length >= 2) {
    const hh = highs[highs.length - 1].p > highs[highs.length - 2].p;
    const hl = lows[lows.length - 1].p > lows[lows.length - 2].p;
    if (hh && hl) {
      score += 2;
      notes.push("Market structure bullish (higher high + higher low)");
    } else if (!hh && !hl) {
      score -= 2;
      notes.push("Market structure bearish (lower high + lower low)");
    } else notes.push("Market structure transisi/sideways");
  }
  const lastClose = c[n];
  if (sh !== null && lastClose > sh) {
    score += 1;
    notes.push(`BOS naik: close di atas swing high ${sh}`);
  }
  if (sl !== null && lastClose < sl) {
    score -= 1;
    notes.push(`BOS turun: close di bawah swing low ${sl}`);
  }

  // Liquidity sweep: wick menembus swing lama lalu close kembali (5 candle terakhir)
  const old = n - 5;
  const rh = highs.filter((s) => s.i < old);
  const rl = lows.filter((s) => s.i < old);
  if (rh.length || rl.length) {
    const ph = rh.length ? rh[rh.length - 1].p : Infinity;
    const pl = rl.length ? rl[rl.length - 1].p : -Infinity;
    for (let i = n - 4; i <= n; i++) {
      if (k[i].h > ph && k[i].c < ph) {
        score -= 1;
        notes.push(`Liquidity sweep di atas ${ph}, ditolak (bearish)`);
        break;
      }
      if (k[i].l < pl && k[i].c > pl) {
        score += 1;
        notes.push(`Liquidity sweep di bawah ${pl}, ditolak (bullish)`);
        break;
      }
    }
  }

  // Fair value gap terdekat yang belum terisi
  let fvg: string | null = null;
  let best = Infinity;
  for (let i = Math.max(2, n - 30); i <= n; i++) {
    const after = k.slice(i + 1);
    if (k[i].l > k[i - 2].h && !after.some((x) => x.l <= k[i - 2].h)) {
      const d = Math.abs(price - k[i - 2].h);
      if (d < best) {
        best = d;
        fvg = `FVG bullish belum terisi ${k[i - 2].h}–${k[i].l}`;
      }
    }
    if (k[i].h < k[i - 2].l && !after.some((x) => x.h >= k[i - 2].l)) {
      const d = Math.abs(price - k[i - 2].l);
      if (d < best) {
        best = d;
        fvg = `FVG bearish belum terisi ${k[i].h}–${k[i - 2].l}`;
      }
    }
  }
  if (fvg) notes.push(fvg);

  // Order flow (pendekatan): rasio volume taker-beli 20 candle
  let takerBuy: number | null = null;
  const last = k.slice(-20);
  if (last.every((x) => x.tb !== null)) {
    const vs = last.reduce((s, x) => s + x.v, 0);
    takerBuy = vs ? last.reduce((s, x) => s + (x.tb ?? 0), 0) / vs : 0.5;
    if (takerBuy > 0.53) {
      score += 1;
      notes.push(`Taker buy ${(takerBuy * 100).toFixed(1)}%: tekanan beli`);
    } else if (takerBuy < 0.47) {
      score -= 1;
      notes.push(`Taker buy ${(takerBuy * 100).toFixed(1)}%: tekanan jual`);
    } else notes.push(`Taker buy ${(takerBuy * 100).toFixed(1)}%: seimbang`);
  }

  // Kekuatan tren: saat pasar sideways (ADX rendah) sinyal berbasis tren dikurangi karena sering palsu.
  const adxV = adx(k);
  if (adxV != null) {
    if (adxV < 18) {
      score = Math.round(score * 0.6 * 10) / 10;
      notes.push(`ADX ${adxV.toFixed(0)}: pasar sideways, sinyal tren dilemahkan`);
    } else if (adxV >= 28) notes.push(`ADX ${adxV.toFixed(0)}: tren kuat`);
  }
  // Konfirmasi volume: pergerakan besar tanpa volume cenderung palsu; dengan volume tinggi lebih bisa dipercaya.
  const rv = relVolume(k.map((x) => x.v));
  if (rv != null) {
    const body = k[n].c - k[n].o;
    if (rv >= 1.5 && Math.abs(body) > 0.5 * atr) {
      score += body > 0 ? 1 : -1;
      notes.push(`Volume ${rv.toFixed(1)}x normal pada candle ${body > 0 ? "naik" : "turun"}: gerakan dikonfirmasi volume`);
    } else if (rv < 0.7 && ((sh !== null && lastClose > sh) || (sl !== null && lastClose < sl))) {
      score += lastClose > (sh ?? Infinity) ? -1 : 1;
      notes.push(`Breakout dengan volume rendah (${rv.toFixed(1)}x): rawan palsu`);
    }
  }
  const dv = rsiDivergence(highs, lows, rsiSeries(c), n);
  if (dv) {
    score += dv.dir;
    notes.push(dv.text);
  }
  const sq = squeeze(c);
  if (sq && sq.pct <= 0.15) notes.push(`Volatilitas terjepit (persentil ${(sq.pct * 100).toFixed(0)}): potensi gerakan besar, arah belum pasti`);
  score = Math.max(-10, Math.min(10, score));

  const supports = lows.slice(-6).map((s) => s.p).filter((p) => p < price).sort((a, b) => b - a).slice(0, 2);
  const resistances = highs.slice(-6).map((s) => s.p).filter((p) => p > price).sort((a, b) => a - b).slice(0, 2);

  return { tf, score, price, rsi, atr, ema50: e50, swingHigh: sh, swingLow: sl, supports, resistances, notes, takerBuy, adx: adxV, relVol: rv, squeezePct: sq ? sq.pct : null, source: set.source };
}

export type Decision = "LONG" | "SHORT" | "WAIT";
export interface Analysis {
  coin: string;
  at: number;
  source: string;
  decision: Decision;
  score: number;
  confidence: number | null;
  validity: "Tinggi" | "Sedang" | "Rendah";
  price: number;
  levels: { entry: number; sl: number; tp: number[]; rr: number[]; riskPct: number } | null;
  warnings: string[];
  derivatives: { fundingPct: number; oiUsd: number | null } | null;
  /** faktor tambahan di luar indikator harga (derivatif); vote positif = mendukung LONG */
  extra: ExtraFactor[];
  tfs: { tf: TfId; score: number; rsi: number; notes: string[]; supports: number[]; resistances: number[]; takerBuy: number | null }[];
  scenarios: { bullish: string; bearish: string };
  invalidation: string;
  conclusion: string;
  method: string;
  limitations: string[];
}

const R_MULT = [1.5, 2.5, 4];
const fx = (n: number) => (n >= 100 ? n.toFixed(2) : n >= 1 ? n.toFixed(4) : n.toPrecision(5));

export async function analyzeCoin(coinIn: string): Promise<Analysis> {
  const coin = coinIn.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/USDT$/, "");
  if (!coin) throw new Error("Koin tidak valid");
  const sets = await Promise.all(ANALYSIS_TFS.map((t) => fetchCandles(coin, t.id, 300)));
  const res = sets.map((s, i) => analyzeTf(ANALYSIS_TFS[i].id, s));
  const wsum = ANALYSIS_TFS.reduce((s, t) => s + t.weight * 10, 0);
  const techTotal = res.reduce((s, x, i) => s + ANALYSIS_TFS[i].weight * x.score, 0) / wsum;

  // Derivatif Binance: funding, OI (+ perubahan 24 jam), rasio long/short trader teratas. Gagal = dilewati.
  let derivatives: Analysis["derivatives"] = null;
  let extra: ExtraFactor[] = [];
  try {
    const sym = `${coin}USDT`;
    const [p, o] = await Promise.all([
      getJson<{ lastFundingRate: string; markPrice: string }>(`https://fapi.binance.com/fapi/v1/premiumIndex?symbol=${sym}`),
      getJson<{ openInterest: string }>(`https://fapi.binance.com/fapi/v1/openInterest?symbol=${sym}`),
    ]);
    derivatives = { fundingPct: Number(p.lastFundingRate) * 100, oiUsd: Number(o.openInterest) * Number(p.markPrice) };
    const [hist, top] = await Promise.all([
      getJson<{ sumOpenInterestValue: string }[]>(`https://fapi.binance.com/futures/data/openInterestHist?symbol=${sym}&period=1h&limit=25`).catch(() => null),
      getJson<{ longShortRatio: string }[]>(`https://fapi.binance.com/futures/data/topLongShortPositionRatio?symbol=${sym}&period=1h&limit=1`).catch(() => null),
    ]);
    const oi0 = hist && hist.length >= 24 ? Number(hist[0].sumOpenInterestValue) : null;
    const oi1 = hist && hist.length ? Number(hist[hist.length - 1].sumOpenInterestValue) : null;
    const h1c = sets[1].bars;
    const pc0 = h1c.length > 25 ? h1c[h1c.length - 25].c : null;
    extra = derivFactors({
      fundingPct: derivatives.fundingPct,
      oiChange24hPct: oi0 && oi1 ? (oi1 / oi0 - 1) * 100 : null,
      priceChange24hPct: pc0 ? (h1c[h1c.length - 1].c / pc0 - 1) * 100 : null,
      topLsRatio: top && top.length ? Number(top[0].longShortRatio) : null,
    });
  } catch {
    /* derivatif Binance tidak tersedia untuk koin/region ini */
  }
  const total = Math.max(-1, Math.min(1, techTotal + derivScore(extra)));
  const decision: Decision = total >= 0.25 ? "LONG" : total <= -0.25 ? "SHORT" : "WAIT";
  const sgn = decision === "LONG" ? 1 : -1;
  const agree = decision === "WAIT" ? 0 : res.filter((x) => Math.sign(x.score) === sgn).length / res.length;
  const confidence = decision === "WAIT" ? null : Math.round(Math.min(1, Math.abs(total) / 0.5) * 70 + agree * 30);

  const h1 = res[1];
  const price = res[0].price;
  let levels: Analysis["levels"] = null;
  if (decision !== "WAIT") {
    let risk = 1.5 * h1.atr;
    // SL di balik swing 1h terdekat bila jaraknya wajar (1x–2.5x ATR)
    const struct = decision === "LONG" ? h1.swingLow : h1.swingHigh;
    if (struct !== null) {
      const d = Math.abs(price - struct) + 0.25 * h1.atr;
      if (d >= h1.atr && d <= 2.5 * h1.atr && (decision === "LONG" ? struct < price : struct > price)) risk = d;
    }
    levels = {
      entry: price,
      sl: price - sgn * risk,
      tp: R_MULT.map((m) => price + sgn * risk * m),
      rr: R_MULT,
      riskPct: (risk / price) * 100,
    };
  }

  const warnings: string[] = [];
  if (decision !== "WAIT") {
    if (Math.sign(res[2].score) === -sgn) warnings.push("Timeframe 4h berlawanan arah dengan sinyal.");
    if (Math.sign(res[3].score) === -sgn) warnings.push("Timeframe 1d berlawanan arah dengan sinyal.");
    if (decision === "LONG" && h1.rsi > 75) warnings.push("RSI 1h jenuh beli: entry kejar harga berisiko.");
    if (decision === "SHORT" && h1.rsi < 25) warnings.push("RSI 1h jenuh jual: entry kejar harga berisiko.");
  }

  if (derivatives && decision === "LONG" && derivatives.fundingPct > 0.05) warnings.push("Funding sangat positif: posisi long padat, risiko long squeeze.");
  if (derivatives && decision === "SHORT" && derivatives.fundingPct < -0.05) warnings.push("Funding sangat negatif: posisi short padat, risiko short squeeze.");
  if (decision !== "WAIT") {
    for (const f of extra) if (f.name !== "Funding" && f.vote * sgn <= -0.5) warnings.push(f.text);
    if (res[1].squeezePct != null && res[1].squeezePct <= 0.15) warnings.push("Volatilitas 1h terjepit: gerakan besar mungkin segera datang, arahnya belum pasti.");
  }

  const validity: Analysis["validity"] =
    decision === "WAIT" ? "Rendah" : agree >= 0.75 && Math.abs(total) >= 0.4 ? "Tinggi" : agree >= 0.5 && Math.abs(total) >= 0.3 ? "Sedang" : "Rendah";

  const scenarios = {
    bullish: h1.swingHigh
      ? `Close 1h di atas swing high ${fx(h1.swingHigh)} mengonfirmasi lanjutan naik; bertahan di atas EMA50 1h (${fx(h1.ema50)}) menjaga bias naik.${h1.resistances[0] ? ` Resistance terdekat ${fx(h1.resistances[0])}.` : ""}`
      : "Belum ada swing high 1h yang jelas.",
    bearish: h1.swingLow
      ? `Close 1h di bawah swing low ${fx(h1.swingLow)} mengonfirmasi lanjutan turun; gagal merebut EMA50 1h (${fx(h1.ema50)}) menjaga bias turun.${h1.supports[0] ? ` Support terdekat ${fx(h1.supports[0])}.` : ""}`
      : "Belum ada swing low 1h yang jelas.",
  };
  const invalidation = levels
    ? `Sinyal ${decision} batal bila harga close 1h ${decision === "LONG" ? "di bawah" : "di atas"} ${fx(levels.sl)}.`
    : "Tidak ada sinyal. Tunggu break swing high/low 1h dengan konfirmasi volume.";
  const tfLine = res.map((x) => `${x.tf} ${x.score > 0 ? "+" : ""}${x.score}`).join(", ");
  const conclusion =
    decision === "WAIT"
      ? `${coin}: sinyal campur (skor ${total.toFixed(2)}; ${tfLine}). Tidak ada keunggulan jelas, lebih baik menunggu.`
      : `${coin}: bias ${decision} (skor ${total.toFixed(2)}; ${tfLine}). ${Math.round(agree * 4)} dari 4 timeframe searah. Validitas ${validity.toLowerCase()}.${warnings.length ? ` Perhatikan: ${warnings[0]}` : ""}`;

  return {
    coin,
    at: Date.now(),
    source: sets[0].source === "Binance Futures" ? "Binance Futures (candle, funding, OI)" : "OKX (candle); Binance tidak tersedia untuk pair ini",
    decision,
    score: Number(total.toFixed(3)),
    confidence,
    validity,
    price,
    levels,
    warnings,
    derivatives,
    extra,
    tfs: res.map((x) => ({ tf: x.tf, score: x.score, rsi: Number(x.rsi.toFixed(1)), notes: x.notes, supports: x.supports, resistances: x.resistances, takerBuy: x.takerBuy })),
    scenarios,
    invalidation,
    conclusion,
    method:
      "Skor konfluensi (EMA, RSI, MACD, market structure, BOS, liquidity sweep, rasio taker-buy, kekuatan tren ADX, konfirmasi volume, divergensi RSI) ditambah koreksi posisi derivatif (funding, perubahan open interest, rasio trader besar; maksimal ±0,15) pada 15m/1h/4h/1d dengan bobot 1/2/3/2. SL = 1,5×ATR(1h) atau di balik swing 1h terdekat. TP = 1,5R / 2,5R / 4R. Confidence = kekuatan skor + kesepakatan antar timeframe; bukan peluang menang.",
    limitations: [
      "Order flow memakai rasio taker-buy dari candle, bukan footprint atau orderbook.",
      "Smart Money Concepts disederhanakan (swing, BOS, sweep, FVG).",
      "Berita dan on-chain dirangkum di tab Ringkasan AI, belum menjadi bagian skor ini; keadaan makro dan whale dinilai di kartu verdict terpadu.",
      "Ini alat bantu keputusan, bukan prediksi dan bukan nasihat keuangan.",
    ],
  };
}

/* ---------------- backtest ---------------- */
export type Strategy = "ema_cross" | "rsi_revert" | "breakout" | "combo";
export interface BtParams {
  coin: string;
  tf: TfId;
  strategy: Strategy;
  fast: number;
  slow: number;
  feePct: number;
  slipPct: number;
  allowShort: boolean;
  atrStop: number; // 0 = tanpa stop
}
export interface BtTrade {
  side: "LONG" | "SHORT";
  entryT: number;
  exitT: number;
  entry: number;
  exit: number;
  retPct: number;
  reason: string;
}
export interface BtResult {
  coin: string;
  tf: TfId;
  source: string;
  bars: number;
  from: number;
  to: number;
  trades: BtTrade[];
  stats: { returnPct: number; buyHoldPct: number; winRate: number; profitFactor: number | null; maxDrawdownPct: number; avgTradePct: number; trades: number };
  equity: number[];
}

export async function runBacktest(p: BtParams): Promise<BtResult> {
  const set = await fetchCandles(p.coin, p.tf, 1000);
  const k = set.bars.slice(0, -1);
  const c = k.map((x) => x.c);
  const fast = ema(c, Math.max(2, p.fast));
  const slow = ema(c, Math.max(3, p.slow));
  const rsi = rsiSeries(c);
  const atr = atrSeries(k);
  const N = Math.max(5, p.fast);
  const cost = (p.feePct + p.slipPct) / 100;

  // sinyal di close candle i → eksekusi di open candle i+1 (tanpa lookahead)
  const signal = (i: number, pos: 0 | 1 | -1): 0 | 1 | -1 | null => {
    if (p.strategy === "ema_cross") {
      if (fast[i - 1] <= slow[i - 1] && fast[i] > slow[i]) return 1;
      if (fast[i - 1] >= slow[i - 1] && fast[i] < slow[i]) return p.allowShort ? -1 : 0;
      return null;
    }
    if (p.strategy === "rsi_revert") {
      if (pos === 0) {
        if (rsi[i] < 30) return 1;
        if (rsi[i] > 70 && p.allowShort) return -1;
        return null;
      }
      if (pos === 1 && rsi[i] > 50) return 0;
      if (pos === -1 && rsi[i] < 50) return 0;
      return null;
    }
    if (p.strategy === "combo") {
      // Tren terkonfirmasi: masuk hanya bila tiga syarat searah (tren EMA, tembus Donchian N, RSI tidak jenuh);
      // keluar bila harga tembus Donchian 10 candle berlawanan atau tren EMA berbalik.
      const X = 10;
      if (i < N + 1) return null;
      const hiN = Math.max(...k.slice(i - N, i).map((x) => x.h));
      const loN = Math.min(...k.slice(i - N, i).map((x) => x.l));
      const hiX = Math.max(...k.slice(i - X, i).map((x) => x.h));
      const loX = Math.min(...k.slice(i - X, i).map((x) => x.l));
      const up = fast[i] > slow[i], down = fast[i] < slow[i];
      if (pos === 0) {
        if (up && c[i] > hiN && rsi[i] >= 50 && rsi[i] <= 78) return 1;
        if (down && c[i] < loN && rsi[i] <= 50 && rsi[i] >= 22 && p.allowShort) return -1;
        return null;
      }
      if (pos === 1 && (c[i] < loX || down)) return 0;
      if (pos === -1 && (c[i] > hiX || up)) return 0;
      return null;
    }
    // breakout Donchian N
    if (i < N + 1) return null;
    const hi = Math.max(...k.slice(i - N, i).map((x) => x.h));
    const lo = Math.min(...k.slice(i - N, i).map((x) => x.l));
    if (c[i] > hi) return 1;
    if (c[i] < lo) return p.allowShort ? -1 : 0;
    return null;
  };

  const trades: BtTrade[] = [];
  let pos: 0 | 1 | -1 = 0;
  let entry = 0;
  let entryT = 0;
  let stop = 0;
  let eq = 1;
  const equity: number[] = [1];
  const warm = Math.max(p.slow, 30);

  const close = (i: number, price: number, reason: string) => {
    const gross = pos === 1 ? price / entry - 1 : 1 - price / entry;
    const ret = gross - 2 * cost;
    eq *= 1 + ret;
    trades.push({ side: pos === 1 ? "LONG" : "SHORT", entryT, exitT: k[i].t, entry, exit: price, retPct: ret * 100, reason });
    pos = 0;
  };

  for (let i = warm; i < k.length - 1; i++) {
    if (pos !== 0 && p.atrStop > 0) {
      const hit = pos === 1 ? k[i].l <= stop : k[i].h >= stop;
      if (hit) close(i, stopFillPrice(pos, stop, k[i].o), "Stop ATR");
    }
    const s = signal(i, pos);
    if (s !== null && s !== pos) {
      const nextOpen = k[i + 1].o;
      if (pos !== 0) close(i + 1, nextOpen, "Sinyal balik/keluar");
      if (s !== 0) {
        pos = s;
        entry = nextOpen;
        entryT = k[i + 1].t;
        stop = p.atrStop > 0 ? entry - s * p.atrStop * atr[i] : 0;
      }
    }
    const mtm = pos === 0 ? eq : eq * (1 + (pos === 1 ? c[i] / entry - 1 : 1 - c[i] / entry));
    equity.push(mtm);
  }
  if (pos !== 0) close(k.length - 1, c[k.length - 1], "Akhir data");

  let peak = 1;
  let mdd = 0;
  for (const e of equity) {
    peak = Math.max(peak, e);
    mdd = Math.max(mdd, (peak - e) / peak);
  }
  const wins = trades.filter((t) => t.retPct > 0);
  const gp = wins.reduce((s, t) => s + t.retPct, 0);
  const gl = trades.filter((t) => t.retPct <= 0).reduce((s, t) => s - t.retPct, 0);
  const step = Math.max(1, Math.floor(equity.length / 200));
  return {
    coin: p.coin.toUpperCase(),
    tf: p.tf,
    source: set.source,
    bars: k.length,
    from: k[0].t,
    to: k[k.length - 1].t,
    trades: trades.slice(-60),
    stats: {
      returnPct: (eq - 1) * 100,
      buyHoldPct: (c[c.length - 1] / c[warm] - 1) * 100,
      winRate: trades.length ? (wins.length / trades.length) * 100 : 0,
      profitFactor: gl > 0 ? gp / gl : gp > 0 ? null : 0,
      maxDrawdownPct: mdd * 100,
      avgTradePct: trades.length ? trades.reduce((s, t) => s + t.retPct, 0) / trades.length : 0,
      trades: trades.length,
    },
    equity: equity.filter((_, i) => i % step === 0),
  };
}
