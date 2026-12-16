import { cached } from "../cache";
import { fundingHistory, futuresHistory, openInterestHistory } from "./data";
import { icStat } from "./decision";
import { logReturns, mean, ols, quantile, rng, rollingMean, rollingZ, sortedCopy, std } from "./math";
import { whaleSnapshot } from "../whales";
import { prepAsset, type AssetData } from "./strategies";

/**
 * Event study: apakah suatu kejadian pasar (funding ekstrem, lonjakan volume/taker, liquidity sweep) diikuti
 * return abnormal yang signifikan? Return abnormal = return aktual − model pasar (BTC) yang diestimasi pada 120 hari
 * SEBELUM kejadian (causal). Signifikansi dari uji-t, placebo (hari acak) dan koreksi Bonferroni.
 */

export const HORIZONS = [1, 3, 5, 10];
export interface HorizonStat {
  h: number;
  n: number;
  meanCarPct: number;
  medianCarPct: number;
  hitRate: number;
  t: number;
  ciLowPct: number;
  ciHighPct: number;
  pPlacebo: number;
  pAdj: number;
  significant: boolean;
}
export interface EventResult {
  id: string;
  name: string;
  definition: string;
  events: number;
  stats: HorizonStat[];
}
export interface EventStudyData {
  coin: string;
  at: number;
  stale?: boolean;
  days: number;
  benchmark: string;
  results: EventResult[];
  correlations: { name: string; h: number; ic: number | null; t: number | null; n: number; verdict: string }[];
  rollingIc: { name: string; t: number[]; ic: (number | null)[] }[];
  onchain: { item: string; status: "real-time" | "delayed" | "unavailable" | "terbatas"; note: string }[];
  whaleLive: { eventsInBuffer: number; bufferSpanHours: number; byCoin: { coin: string; netUsd: number; events: number }[] } | null;
  warnings: string[];
  method: string[];
}

export const GAP = 10;

function abnormalReturns(a: AssetData, btc: AssetData | null): { ar: number[]; bench: string } {
  const T = a.lr.length;
  const ar = new Array(T).fill(NaN);
  let bm: Map<number, number> | null = null;
  if (btc && btc.coin !== a.coin) bm = new Map(btc.ser.t.map((t, i) => [t, i]));
  for (let t = 135; t < T; t++) {
    const lo = t - 130;
    const hi = t - 10;
    if (bm) {
      const ys: number[] = [];
      const xs: number[] = [];
      for (let s = lo; s <= hi; s++) {
        const j = bm.get(a.ser.t[s]);
        if (j !== undefined && j > 0) {
          ys.push(a.lr[s]);
          xs.push(btc!.lr[j]);
        }
      }
      const jt = bm.get(a.ser.t[t]);
      if (ys.length < 80 || jt === undefined) continue;
      try {
        const r = ols(ys, [xs], true);
        ar[t] = a.lr[t] - (r.beta[0] + r.beta[1] * btc!.lr[jt]);
      } catch {
        /* lewati */
      }
    } else ar[t] = a.lr[t] - mean(a.lr.slice(lo, hi + 1));
  }
  return { ar, bench: bm ? "Model pasar vs BTC (OLS 120 hari sebelum kejadian)" : "Mean-adjusted (rata-rata 120 hari sebelum kejadian)" };
}

function carAt(ar: number[], t: number, h: number): number {
  let s = 0;
  for (let k = 1; k <= h; k++) {
    const v = ar[t + k];
    if (!Number.isFinite(v)) return NaN;
    s += v;
  }
  return s;
}

export function evaluateEvents(ar: number[], idx: number[], validDays: number[], nTests: number): HorizonStat[] {
  return HORIZONS.map((h) => {
    const cars = idx.map((t) => carAt(ar, t, h)).filter((x) => Number.isFinite(x));
    const n = cars.length;
    if (n < 5) return { h, n, meanCarPct: NaN, medianCarPct: NaN, hitRate: NaN, t: NaN, ciLowPct: NaN, ciHighPct: NaN, pPlacebo: 1, pAdj: 1, significant: false };
    const m = mean(cars);
    const sd = std(cars);
    const R = rng(1000 + h * 17 + n);
    // placebo: n hari acak dari semua hari valid, 2000 kali
    const pool = validDays.filter((t) => Number.isFinite(carAt(ar, t, h)));
    const placebo: number[] = [];
    for (let k = 0; k < 2000; k++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += carAt(ar, pool[Math.floor(R.uni() * pool.length)], h);
      placebo.push(s / n);
    }
    const pP = (placebo.filter((x) => Math.abs(x - mean(placebo)) >= Math.abs(m - mean(placebo))).length + 1) / (placebo.length + 1);
    const boots: number[] = [];
    for (let k = 0; k < 1000; k++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += cars[Math.floor(R.uni() * n)];
      boots.push(s / n);
    }
    const bs = sortedCopy(boots);
    const pAdj = Math.min(1, pP * nTests);
    return {
      h,
      n,
      meanCarPct: m * 100,
      medianCarPct: quantile(sortedCopy(cars), 0.5) * 100,
      hitRate: cars.filter((x) => x > 0).length / n,
      t: sd > 0 ? m / (sd / Math.sqrt(n)) : 0,
      ciLowPct: quantile(bs, 0.025) * 100,
      ciHighPct: quantile(bs, 0.975) * 100,
      pPlacebo: pP,
      pAdj,
      significant: n >= 30 && pAdj < 0.05,
    };
  });
}

export const thin = (days: number[], gap: number) => {
  const out: number[] = [];
  for (const d of days) if (!out.length || d - out[out.length - 1] > gap) out.push(d);
  return out;
};

async function compute(coin: string): Promise<EventStudyData> {
  const [ser, btcSer] = await Promise.all([futuresHistory(coin, "1d"), coin === "BTC" ? null : futuresHistory("BTC", "1d")]);
  const fa = await fundingHistory(ser.prov.symbol).catch(() => null);
  const fb = btcSer ? await fundingHistory(btcSer.prov.symbol).catch(() => null) : null;
  const a = prepAsset(coin, ser, fa ? fa.points : null);
  const btc = btcSer ? prepAsset("BTC", btcSer, fb ? fb.points : null) : null;
  const T = a.lr.length;
  const { ar, bench } = abnormalReturns(a, btc);
  const warnings: string[] = [];
  const valid: number[] = [];
  for (let t = 140; t + GAP < T; t++) if (Number.isFinite(ar[t])) valid.push(t);
  const fundZ = rollingZ(rollingMean(a.fund, 7).map((v) => (Number.isFinite(v) ? v : 0)), 90);
  const lqv = a.ser.qv.map((v) => Math.log(Math.max(v, 1)));
  const volZ = rollingZ(lqv, 60);
  const imb = a.ser.tqv ? a.ser.tqv.map((v, i) => (a.ser.qv[i] > 0 ? (2 * v - a.ser.qv[i]) / a.ser.qv[i] : 0)) : null;
  const imbZ = imb ? rollingZ(imb, 60) : null;
  const defs: { id: string; name: string; def: string; pick: (t: number) => boolean }[] = [
    { id: "fund_hi", name: "Funding sangat tinggi", def: "z(funding 7h vs 90h) ≥ 2 → posisi long crowded", pick: (t) => fundZ[t] >= 2 },
    { id: "fund_lo", name: "Funding sangat rendah", def: "z(funding 7h vs 90h) ≤ −2 → posisi short crowded", pick: (t) => fundZ[t] <= -2 },
    { id: "vol_spike", name: "Lonjakan volume", def: "z(log volume quote, 60h) ≥ 2,5", pick: (t) => volZ[t] >= 2.5 },
    ...(imbZ
      ? [
          { id: "taker_buy", name: "Lonjakan agresor beli (taker)", def: "z(imbalance taker harian, 60h) ≥ 2", pick: (t: number) => imbZ[t] >= 2 },
          { id: "taker_sell", name: "Lonjakan agresor jual (taker)", def: "z(imbalance taker harian, 60h) ≤ −2", pick: (t: number) => imbZ[t] <= -2 },
        ]
      : []),
    { id: "sweep_lo", name: "Liquidity sweep ke bawah", def: "Low < min low 20 hari lalu close kembali di atasnya", pick: (t) => t > 21 && a.ser.l[t] < Math.min(...a.ser.l.slice(t - 20, t)) && a.ser.c[t] > Math.min(...a.ser.l.slice(t - 20, t)) },
    { id: "sweep_hi", name: "Liquidity sweep ke atas", def: "High > max high 20 hari lalu close kembali di bawahnya", pick: (t) => t > 21 && a.ser.h[t] > Math.max(...a.ser.h.slice(t - 20, t)) && a.ser.c[t] < Math.max(...a.ser.h.slice(t - 20, t)) },
  ];
  const nTests = defs.length * HORIZONS.length;
  const results: EventResult[] = defs.map((d) => {
    const days = thin(valid.filter((t) => d.pick(t)), GAP);
    return { id: d.id, name: d.name, definition: d.def, events: days.length, stats: evaluateEvents(ar, days, valid, nTests) };
  });

  // IC + t-stat Newey–West untuk faktor harian vs return forward
  const cum = [0];
  for (let i = 1; i < T; i++) cum.push(cum[i - 1] + a.lr[i]);
  const fwd = (h: number) => a.lr.map((_, t) => (t + h < T ? cum[t + h] - cum[t] : NaN));
  const vars: { name: string; x: number[] }[] = [
    { name: "Funding z-score", x: fundZ },
    { name: "Volume z-score", x: volZ },
    ...(imbZ ? [{ name: "Taker imbalance z-score", x: imbZ }] : []),
    { name: "Momentum 20 hari", x: a.lr.map((_, t) => (t >= 20 ? cum[t] - cum[t - 20] : NaN)) },
  ];
  const correlations: EventStudyData["correlations"] = [];
  const rollingIc: EventStudyData["rollingIc"] = [];
  for (const v of vars) {
    for (const h of [1, 5]) {
      const f = fwd(h);
      const st = icStat(v.x.slice(100), f.slice(100), h);
      const sig = Number.isFinite(st.t) && Math.abs(st.t) >= 2.58 ? "signifikan (|t|≥2,58)" : Number.isFinite(st.t) && Math.abs(st.t) >= 1.96 ? "marginal (|t|≥1,96; belum dikoreksi multi-uji)" : "tidak signifikan";
      correlations.push({ name: v.name, h, ic: Number.isFinite(st.ic) ? st.ic : null, t: Number.isFinite(st.t) ? st.t : null, n: st.n, verdict: sig });
    }
    const f5 = fwd(5);
    const ts: number[] = [];
    const ics: (number | null)[] = [];
    for (let t = 365 + 100; t < T; t += 30) {
      const s = icStat(v.x.slice(t - 365, t - 5), f5.slice(t - 365, t - 5), 5);
      ts.push(a.ser.t[t]);
      ics.push(Number.isFinite(s.ic) ? s.ic : null);
    }
    rollingIc.push({ name: v.name + " (h=5, jendela 365h)", t: ts, ic: ics });
  }

  // OI: hanya 30 hari
  let oiNote = "Tidak dapat dimuat";
  try {
    const oi = await openInterestHistory(ser.prov.symbol, "1d");
    oiNote = `${oi.t.length} titik harian (±30 hari): terlalu sedikit untuk uji prediktif (butuh ≥ 250); hanya ditampilkan sebagai konteks`;
  } catch {
    /* tetap */
  }
  let whaleLive: EventStudyData["whaleLive"] = null;
  try {
    const snap = whaleSnapshot();
    const byCoin = new Map<string, { n: number; e: number }>();
    for (const e of snap.events) {
      const sgn = e.side === "buy" || e.side === "long" ? 1 : e.side === "sell" || e.side === "short" ? -1 : 0;
      if (!sgn) continue;
      const x = byCoin.get(e.coin.toUpperCase()) ?? { n: 0, e: 0 };
      x.n += sgn * e.usd;
      x.e++;
      byCoin.set(e.coin.toUpperCase(), x);
    }
    const ts = snap.events.map((e) => e.t);
    whaleLive = { eventsInBuffer: snap.events.length, bufferSpanHours: ts.length ? (Math.max(...ts) - Math.min(...ts)) / 3_600_000 : 0, byCoin: [...byCoin.entries()].map(([c, v]) => ({ coin: c, netUsd: v.n, events: v.e })).sort((x, y) => Math.abs(y.netUsd) - Math.abs(x.netUsd)).slice(0, 8) };
  } catch {
    /* whale feed belum aktif */
  }
  return {
    coin,
    at: Date.now(),
    days: T,
    benchmark: bench,
    results,
    correlations,
    rollingIc,
    onchain: [
      { item: "Whale (trade besar & posisi Hyperliquid) — langsung", status: "real-time", note: "Hanya buffer memori proses saat ini; tidak menyimpan histori" },
      { item: "Whale / smart-money — histori", status: "unavailable", note: "Tidak ada sumber gratis berhistori. Uji prediktif whale tidak dapat dilakukan tanpa data berbayar (mis. Glassnode/CryptoQuant/Nansen) atau database sendiri yang merekam bertahap" },
      { item: "Exchange netflow", status: "delayed", note: "Coin Metrics Community (harian, berhistori). BTC/ETH terjamin; koin lain dicoba otomatis dan ditandai bila tidak didukung. Lihat panel On-chain di bawah" },
      { item: "Profitabilitas wallet historis", status: "unavailable", note: "Butuh indeks on-chain berlabel; modul Wallet menampilkan transaksi per alamat saja" },
      { item: "Funding rate historis", status: "delayed", note: "Lengkap sejak kontrak" },
      { item: "Open interest historis", status: "terbatas", note: oiNote },
      { item: "CVD / taker flow historis", status: "delayed", note: "Dari kline futures harian" },
    ],
    whaleLive,
    warnings: [
      `Menguji ${nTests} kombinasi kejadian×horizon: p-value dikoreksi Bonferroni (pAdj). Hanya n ≥ 30 dan pAdj < 0,05 yang disebut signifikan.`,
      "Kejadian berdekatan (≤ 10 hari) digabung agar CAR tidak tumpang-tindih.",
      ...(fa ? [] : ["Funding historis tidak tersedia: kejadian funding dilewati."]),
    ],
    method: ["AR_t = r_t − (α̂ + β̂ r_BTC,t); α̂, β̂ dari OLS 120 hari berakhir 10 hari sebelum t (causal).", "CAR(1,h) = Σ_{k=1..h} AR_{t+k}; sinyal di close t, hasil dihitung mulai bar berikutnya.", "p-placebo: 2000 kali n hari acak (seed tetap); CI: bootstrap 1000 kali.", "IC = korelasi faktor vs return forward; t Newey–West (lag h−1)."],
  };
}

export async function eventStudy(coinIn: string): Promise<EventStudyData> {
  const coin = coinIn.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/USDT$/, "");
  const r = await cached(`qev:${coin}`, 30 * 60_000, () => compute(coin));
  return { ...r.value, at: r.at, stale: r.stale };
}
export { logReturns };
