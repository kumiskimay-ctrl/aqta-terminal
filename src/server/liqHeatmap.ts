import { cached, getJson } from "./cache";
import { instId, okxCandles, okxOi, okxTaker, TF_SEC, type Tf } from "./okxSeries";

/**
 * Heatmap likuidasi (estimasi). Tidak ada bursa yang membuka posisi trader secara publik, jadi level likuidasi
 * diperkirakan dari data publik: kenaikan open interest = posisi baru, porsi long/short dari volume taker,
 * harga masuk dari rentang candle, lalu harga likuidasi dihitung untuk beberapa tingkat leverage.
 * Level hilang saat harga menyentuhnya (posisi terlikuidasi). Tiga model memakai asumsi berbeda.
 */

export type Exchange = "okx" | "binance" | "bybit";
export const EXCHANGES: Record<Exchange, string> = { okx: "OKX", binance: "Binance", bybit: "Bybit" };

export interface Bar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  /** Volume USD */
  volume: number;
  /** Open interest USD (null bila tak ada) */
  oi: number | null;
  /** Volume taker beli / jual USD (null bila tak ada) */
  buy: number | null;
  sell: number | null;
}

export const RANGES = {
  "12h": { label: "12 jam", tf: "5m", cols: 144 },
  "24h": { label: "24 jam", tf: "5m", cols: 288 },
  "48h": { label: "48 jam", tf: "15m", cols: 192 },
  "3d": { label: "3 hari", tf: "15m", cols: 288 },
  "1w": { label: "1 minggu", tf: "1H", cols: 168 },
  "2w": { label: "2 minggu", tf: "1H", cols: 336 },
  "1M": { label: "1 bulan", tf: "4H", cols: 180 },
  "3M": { label: "3 bulan", tf: "1D", cols: 90 },
} as const satisfies Record<string, { label: string; tf: Tf; cols: number }>;
export type RangeId = keyof typeof RANGES;

const HISTORY_TF: Record<Tf, Tf> = { "5m": "1H", "15m": "1H", "1H": "4H", "4H": "1D", "1D": "1D" };

interface Model {
  label: string;
  desc: string;
  tiers: [number, number][];
  /** hari histori sebelum jendela tampilan */
  lookbackDays: number;
  takerSplit: boolean;
  closeOnOiDrop: boolean;
  /** porsi volume yang dianggap posisi berganti tangan tanpa mengubah OI */
  turnover: number;
  /** waktu paruh posisi (hari), 0 = tanpa peluruhan */
  halfLifeDays: number;
}

export const MODELS: Record<"1" | "2" | "3", Model> = {
  "1": {
    label: "Model 1",
    desc: "Sederhana: hanya kenaikan OI, long/short 50:50, leverage 10–100x, histori 3 hari.",
    tiers: [
      [10, 0.2],
      [25, 0.3],
      [50, 0.3],
      [100, 0.2],
    ],
    lookbackDays: 3,
    takerSplit: false,
    closeOnOiDrop: false,
    turnover: 0,
    halfLifeDays: 0,
  },
  "2": {
    label: "Model 2",
    desc: "Porsi long/short dari volume taker, OI turun = posisi ditutup, leverage 5–100x, histori 7 hari.",
    tiers: [
      [5, 0.1],
      [10, 0.25],
      [25, 0.3],
      [50, 0.2],
      [100, 0.15],
    ],
    lookbackDays: 7,
    takerSplit: true,
    closeOnOiDrop: true,
    turnover: 0,
    halfLifeDays: 0,
  },
  "3": {
    label: "Model 3",
    desc: "Paling lengkap: Model 2 + perputaran posisi dari volume, sebaran leverage 3–100x, peluruhan posisi lama, histori 30 hari.",
    tiers: [
      [3, 0.05],
      [5, 0.1],
      [10, 0.2],
      [20, 0.2],
      [25, 0.15],
      [50, 0.15],
      [75, 0.07],
      [100, 0.08],
    ],
    lookbackDays: 30,
    takerSplit: true,
    closeOnOiDrop: true,
    turnover: 0.04,
    halfLifeDays: 14,
  },
};
export type ModelId = keyof typeof MODELS;

/* ------------------------------------------------------------------ sumber data per bursa */

function merge(candles: Omit<Bar, "oi" | "buy" | "sell">[], oi: { time: number; value: number }[], taker: { time: number; buy: number; sell: number }[]): Bar[] {
  const oiBy = new Map(oi.map((o) => [o.time, o.value]));
  const tkBy = new Map(taker.map((t) => [t.time, t]));
  let lastOi: number | null = null;
  return candles.map((c) => {
    const o = oiBy.get(c.time);
    if (o != null) lastOi = o;
    const t = tkBy.get(c.time);
    return { ...c, oi: o ?? lastOi, buy: t?.buy ?? null, sell: t?.sell ?? null };
  });
}

async function okxBars(coin: string, tf: Tf, from: number): Promise<Bar[]> {
  const need = Math.ceil((Date.now() / 1000 - from) / TF_SEC[tf]) + 2;
  const pg = Math.min(12, Math.ceil(need / 100));
  const [c, o, t] = await Promise.all([okxCandles(coin, tf, pg), okxOi(coin, tf, pg), okxTaker(coin, tf, pg)]);
  if (!c.length) throw new Error(`${instId(coin)} tidak ada di OKX`);
  return merge(c, o, t).filter((b) => b.time >= from);
}

const BN_TF: Record<Tf, string> = { "5m": "5m", "15m": "15m", "1H": "1h", "4H": "4h", "1D": "1d" };

async function binanceBars(coin: string, tf: Tf, from: number): Promise<Bar[]> {
  const sym = `${coin.toUpperCase()}USDT`;
  const step = TF_SEC[tf] * 1000;
  const candles: Bar[] = [];
  for (let start = from * 1000; start < Date.now() && candles.length < 6000; ) {
    const k = await getJson<(string | number)[][]>(`https://fapi.binance.com/fapi/v1/klines?symbol=${sym}&interval=${BN_TF[tf]}&startTime=${start}&limit=1500`);
    if (!k.length) break;
    for (const r of k) {
      const vol = Number(r[7]);
      const buy = Number(r[10]);
      candles.push({ time: Number(r[0]) / 1000, open: Number(r[1]), high: Number(r[2]), low: Number(r[3]), close: Number(r[4]), volume: vol, oi: null, buy, sell: vol - buy });
    }
    start = Number(k[k.length - 1][0]) + step;
    if (k.length < 1500) break;
  }
  // Riwayat OI Binance hanya 30 hari terakhir, maks 500 per panggilan.
  const oi: { time: number; value: number }[] = [];
  const oiFrom = Math.max(from * 1000, Date.now() - 29.5 * 86400_000);
  for (let start = oiFrom; start < Date.now() && oi.length < 6000; ) {
    const end = Math.min(Date.now(), start + step * 499);
    const rows = await getJson<{ timestamp: number; sumOpenInterestValue: string }[]>(
      `https://fapi.binance.com/futures/data/openInterestHist?symbol=${sym}&period=${BN_TF[tf]}&limit=500&startTime=${start}&endTime=${end}`,
    ).catch(() => []);
    oi.push(...rows.map((r) => ({ time: r.timestamp / 1000, value: Number(r.sumOpenInterestValue) })));
    start = end + step;
  }
  const oiBy = new Map(oi.map((o) => [o.time, o.value]));
  let last: number | null = null;
  return candles.map((c) => {
    const v = oiBy.get(c.time);
    if (v != null) last = v;
    return { ...c, oi: v ?? last };
  });
}

const BY_TF: Record<Tf, [string, string]> = { "5m": ["5", "5min"], "15m": ["15", "15min"], "1H": ["60", "1h"], "4H": ["240", "4h"], "1D": ["D", "1d"] };

async function bybitBars(coin: string, tf: Tf, from: number): Promise<Bar[]> {
  const sym = `${coin.toUpperCase()}USDT`;
  const [interval, oiInterval] = BY_TF[tf];
  const step = TF_SEC[tf] * 1000;
  const candles: Omit<Bar, "oi" | "buy" | "sell">[] = [];
  for (let end = Date.now(); end > from * 1000 && candles.length < 6000; ) {
    const d = await getJson<{ result: { list: string[][] } }>(
      `https://api.bybit.com/v5/market/kline?category=linear&symbol=${sym}&interval=${interval}&start=${from * 1000}&end=${end}&limit=1000`,
    );
    const rows = d.result.list;
    if (!rows.length) break;
    candles.push(...rows.map((r) => ({ time: Number(r[0]) / 1000, open: Number(r[1]), high: Number(r[2]), low: Number(r[3]), close: Number(r[4]), volume: Number(r[6]) })));
    end = Number(rows[rows.length - 1][0]) - step;
    if (rows.length < 1000) break;
  }
  candles.sort((a, b) => a.time - b.time);
  const closeBy = new Map(candles.map((c) => [c.time, c.close]));
  const oi: { time: number; value: number }[] = [];
  let cursor = "";
  for (let i = 0; i < 30; i++) {
    const d = await getJson<{ result: { list: { openInterest: string; timestamp: string }[]; nextPageCursor?: string } }>(
      `https://api.bybit.com/v5/market/open-interest?category=linear&symbol=${sym}&intervalTime=${oiInterval}&startTime=${from * 1000}&endTime=${Date.now()}&limit=200${cursor ? `&cursor=${cursor}` : ""}`,
    ).catch(() => null);
    if (!d?.result.list.length) break;
    for (const r of d.result.list) {
      const t = Number(r.timestamp) / 1000;
      oi.push({ time: t, value: Number(r.openInterest) * (closeBy.get(t) ?? 0) });
    }
    cursor = d.result.nextPageCursor ?? "";
    if (!cursor) break;
  }
  // Bybit tidak membuka volume taker historis: arah candle dipakai sebagai pendekatan.
  const taker = candles.map((c) => {
    const bias = c.high > c.low ? (c.close - c.open) / (c.high - c.low) : 0;
    const buyShare = 0.5 + bias * 0.2;
    return { time: c.time, buy: c.volume * buyShare, sell: c.volume * (1 - buyShare) };
  });
  return merge(
    candles,
    oi.filter((o) => o.value > 0),
    taker,
  );
}

async function bars(ex: Exchange, coin: string, tf: Tf, from: number): Promise<Bar[]> {
  // Bulatkan `from` agar cache bisa dipakai ulang beberapa menit.
  const fromR = Math.floor(from / 3600) * 3600;
  const ttl = tf === "5m" || tf === "15m" ? 60_000 : 300_000;
  const r = await cached(`liqbars:${ex}:${coin}:${tf}:${fromR}`, ttl, () =>
    ex === "okx" ? okxBars(coin, tf, fromR) : ex === "binance" ? binanceBars(coin, tf, fromR) : bybitBars(coin, tf, fromR),
  );
  return r.value;
}

/* ------------------------------------------------------------------ model */

export interface HeatmapResult {
  coin: string;
  exchanges: string[];
  failed: string[];
  model: ModelId;
  range: RangeId;
  tf: Tf;
  times: number[];
  candles: { time: number; open: number; high: number; low: number; close: number }[];
  oi: (number | null)[];
  lo: number;
  step: number;
  bins: number;
  /** Matriks kolom×bin, Uint16 base64, skala `scale` USD */
  long: string;
  short: string;
  scale: number;
  price: number;
  stats: {
    totalLong: number;
    totalShort: number;
    liqLong: number;
    liqShort: number;
    largest: { price: number; usd: number; side: "long" | "short" } | null;
  };
  above: { price: number; usd: number; pct: number }[];
  below: { price: number; usd: number; pct: number }[];
  at: number;
}

const BLUR = [0, 0.25, 0.5, 0.25, 0];
const MMR = 0.005;

function simulate(series: { hist: Bar[]; disp: Bar[] }, model: Model, lo: number, step: number, bins: number) {
  const L = new Float64Array(bins);
  const S = new Float64Array(bins);
  const colsL: Float32Array[] = [];
  const colsS: Float32Array[] = [];
  let liqLong = 0;
  let liqShort = 0;
  const binOf = (p: number) => Math.floor((p - lo) / step);
  const add = (arr: Float64Array, price: number, usd: number) => {
    const b = binOf(price);
    for (let k = -2; k <= 2; k++) {
      const j = b + k;
      if (j >= 0 && j < bins) arr[j] += usd * BLUR[k + 2];
    }
  };

  const run = (list: Bar[], record: boolean, tfSec: number) => {
    const decay = model.halfLifeDays ? Math.pow(0.5, tfSec / (model.halfLifeDays * 86400)) : 1;
    let prevOi: number | null = null;
    for (const b of list) {
      // 1. Likuidasi: harga menyentuh level.
      const lowBin = binOf(b.low);
      const highBin = binOf(b.high);
      let gotL = 0;
      let gotS = 0;
      for (let j = Math.max(0, lowBin); j < bins; j++) {
        gotL += L[j];
        L[j] = 0;
      }
      for (let j = Math.min(bins - 1, highBin); j >= 0; j--) {
        gotS += S[j];
        S[j] = 0;
      }
      if (record) {
        liqLong += gotL;
        liqShort += gotS;
      }
      // 2. Posisi ditutup / meluruh.
      const dOi = b.oi != null && prevOi != null ? b.oi - prevOi : 0;
      let keep = decay;
      if (model.closeOnOiDrop && dOi < 0 && prevOi) keep *= Math.max(0, 1 + dOi / prevOi);
      const turn = model.turnover && b.oi ? Math.min(b.volume * model.turnover, b.oi * 0.2) : 0;
      if (turn && b.oi) keep *= 1 - turn / b.oi;
      if (keep !== 1) {
        for (let j = 0; j < bins; j++) {
          L[j] *= keep;
          S[j] *= keep;
        }
      }
      // 3. Posisi baru.
      const opened = Math.max(0, dOi) + turn;
      if (opened > 0) {
        let longShare = 0.5;
        if (model.takerSplit && b.buy != null && b.sell != null && b.buy + b.sell > 0) longShare = 0.25 + 0.5 * (b.buy / (b.buy + b.sell));
        const mid = (b.high + b.low + b.close) / 3;
        const entries: [number, number][] = [
          [b.close, 0.6],
          [mid, 0.4],
        ];
        for (const [entry, ew] of entries) {
          for (const [lev, lw] of model.tiers) {
            const usd = opened * ew * lw;
            const lp = entry * (1 - 1 / lev + MMR);
            const sp = entry * (1 + 1 / lev - MMR);
            if (lp < b.low) add(L, lp, usd * longShare);
            if (sp > b.high) add(S, sp, usd * (1 - longShare));
          }
        }
      }
      if (b.oi != null) prevOi = b.oi;
      if (record) {
        colsL.push(Float32Array.from(L));
        colsS.push(Float32Array.from(S));
      }
    }
  };
  return { run, colsL, colsS, L, S, liq: () => ({ liqLong, liqShort }) };
}

function encode(cols: Float32Array[], scale: number, bins: number): string {
  const out = new Uint16Array(cols.length * bins);
  cols.forEach((c, i) => {
    for (let j = 0; j < bins; j++) out[i * bins + j] = Math.min(65535, Math.round((c[j] / scale) * 65535));
  });
  return Buffer.from(out.buffer).toString("base64");
}

/** Level terbesar (puncak lokal) di satu sisi harga. */
function keyLevels(arr: Float64Array, lo: number, step: number, price: number, side: "above" | "below") {
  const peaks: { price: number; usd: number; pct: number }[] = [];
  for (let j = 2; j < arr.length - 2; j++) {
    const p = lo + (j + 0.5) * step;
    if (side === "above" ? p <= price : p >= price) continue;
    if (arr[j] > 0 && arr[j] >= arr[j - 1] && arr[j] >= arr[j + 1] && arr[j] >= arr[j - 2] && arr[j] >= arr[j + 2]) {
      const usd = arr[j - 1] + arr[j] + arr[j + 1];
      peaks.push({ price: p, usd, pct: (p / price - 1) * 100 });
    }
  }
  return peaks.sort((a, b) => b.usd - a.usd).slice(0, 4).sort((a, b) => b.price - a.price);
}

export async function liquidationHeatmap(coin: string, range: RangeId, modelId: ModelId, exchanges: Exchange[]): Promise<HeatmapResult> {
  const R = RANGES[range];
  const model = MODELS[modelId];
  const tf = R.tf as Tf;
  const htf = HISTORY_TF[tf];
  const now = Date.now() / 1000;
  const dispFrom = now - R.cols * TF_SEC[tf];
  const lookback = range === "1M" || range === "3M" ? model.lookbackDays * 3 : model.lookbackDays;
  const histFrom = dispFrom - lookback * 86400;

  const results = await Promise.allSettled(
    exchanges.map(async (ex) => {
      const [disp, hist] = await Promise.all([bars(ex, coin, tf, dispFrom), bars(ex, coin, htf, histFrom)]);
      if (!disp.length) throw new Error("kosong");
      return { ex, disp, hist: hist.filter((b) => b.time + TF_SEC[htf] <= disp[0].time) };
    }),
  );
  const ok = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  const failed = exchanges.filter((_, i) => results[i].status === "rejected").map((e) => EXCHANGES[e]);
  if (!ok.length) throw new Error(`Data ${coin.toUpperCase()} tidak tersedia dari ${failed.join(", ")}`);

  // Kolom & candle mengikuti bursa pertama yang berhasil.
  const base = ok[0].disp;
  const price = base[base.length - 1].close;
  const minLow = Math.min(...base.map((b) => b.low));
  const maxHigh = Math.max(...base.map((b) => b.high));
  const lo = minLow * 0.8;
  const hi = maxHigh * 1.2;
  const bins = 320;
  const step = (hi - lo) / bins;

  const times = base.map((b) => b.time);
  const sumL = times.map(() => new Float32Array(bins));
  const sumS = times.map(() => new Float32Array(bins));
  const finalL = new Float64Array(bins);
  const finalS = new Float64Array(bins);
  let liqLong = 0;
  let liqShort = 0;
  const oiSum = times.map(() => 0 as number | null);

  for (const src of ok) {
    const sim = simulate(src, model, lo, step, bins);
    sim.run(src.hist, false, TF_SEC[htf]);
    sim.run(src.disp, true, TF_SEC[tf]);
    const idx = new Map(src.disp.map((b, i) => [b.time, i]));
    times.forEach((t, i) => {
      const k = idx.get(t);
      if (k == null) return;
      const cl = sim.colsL[k];
      const cs = sim.colsS[k];
      for (let j = 0; j < bins; j++) {
        sumL[i][j] += cl[j];
        sumS[i][j] += cs[j];
      }
      const o = src.disp[k].oi;
      oiSum[i] = o == null ? oiSum[i] : (oiSum[i] ?? 0) + o;
    });
    for (let j = 0; j < bins; j++) {
      finalL[j] += sim.L[j];
      finalS[j] += sim.S[j];
    }
    const l = sim.liq();
    liqLong += l.liqLong;
    liqShort += l.liqShort;
  }

  let scale = 1;
  for (let i = 0; i < times.length; i++) for (let j = 0; j < bins; j++) scale = Math.max(scale, sumL[i][j], sumS[i][j]);

  let largest: HeatmapResult["stats"]["largest"] = null;
  for (let j = 0; j < bins; j++) {
    const p = lo + (j + 0.5) * step;
    if (finalL[j] > (largest?.usd ?? 0)) largest = { price: p, usd: finalL[j], side: "long" };
    if (finalS[j] > (largest?.usd ?? 0)) largest = { price: p, usd: finalS[j], side: "short" };
  }

  return {
    coin: coin.toUpperCase(),
    exchanges: ok.map((o) => EXCHANGES[o.ex]),
    failed,
    model: modelId,
    range,
    tf,
    times,
    candles: base.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })),
    oi: oiSum.map((v) => (v ? v : null)),
    lo,
    step,
    bins,
    long: encode(sumL, scale, bins),
    short: encode(sumS, scale, bins),
    scale,
    price,
    stats: {
      totalLong: finalL.reduce((a, b) => a + b, 0),
      totalShort: finalS.reduce((a, b) => a + b, 0),
      liqLong,
      liqShort,
      largest,
    },
    above: keyLevels(finalS, lo, step, price, "above"),
    below: keyLevels(finalL, lo, step, price, "below"),
    at: Date.now(),
  };
}
