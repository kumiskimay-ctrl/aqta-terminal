import { cached, getJson } from "../cache";
import { liquidationHeatmap } from "../liqHeatmap";
import { whaleSnapshot } from "../whales";
import { mean, ols } from "./math";

/** Market microstructure langsung: order book (imbalance, OFI sampel, market impact), CVD, Kyle's λ, Amihud, sweep, klaster likuidasi. */

const FAPI = "https://fapi.binance.com";
type Lvl = [string, string];
interface Depth {
  bids: Lvl[];
  asks: Lvl[];
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function impact(side: Lvl[], mid: number, notionals: number[], dir: 1 | -1) {
  return notionals.map((N) => {
    let left = N;
    let qty = 0;
    let cost = 0;
    for (const [p, q] of side) {
      const price = Number(p);
      const take = Math.min(left, price * Number(q));
      qty += take / price;
      cost += take;
      left -= take;
      if (left <= 0) break;
    }
    if (left > 0) return { notional: N, slipBps: null as number | null };
    const avg = cost / qty;
    return { notional: N, slipBps: ((avg - mid) / mid) * 1e4 * dir };
  });
}
function band(d: Depth, mid: number, pct: number) {
  const lo = mid * (1 - pct);
  const hi = mid * (1 + pct);
  const b = d.bids.filter(([p]) => Number(p) >= lo).reduce((s, [p, q]) => s + Number(p) * Number(q), 0);
  const a = d.asks.filter(([p]) => Number(p) <= hi).reduce((s, [p, q]) => s + Number(p) * Number(q), 0);
  return { pct, bidUsd: b, askUsd: a, imbalance: b + a > 0 ? (b - a) / (b + a) : 0 };
}

export interface MicroData {
  coin: string;
  symbol: string;
  at: number;
  mid: number;
  spreadBps: number;
  microprice: number;
  bands: ReturnType<typeof band>[];
  impact: { notional: number; buySlipBps: number | null; sellSlipBps: number | null }[];
  ofi: { snapshots: number; spanMs: number; cumulative: number; normalized: number; reading: string };
  cvd: { t: number[]; price: number[]; cvd: number[]; divergence: string };
  kyle: { lambdaBpsPerMUsd: number; t: number; r2: number; n: number } | null;
  amihudBpsPerMUsd: number | null;
  sweeps: { t: number; kind: string; level: number }[];
  liqClusters: { above: { price: number; usd: number; pct: number }[]; below: { price: number; usd: number; pct: number }[]; note: string } | null;
  whale: { net1hUsd: number; net6hUsd: number; events: number } | null;
  limitations: string[];
}

async function compute(coin: string): Promise<MicroData> {
  const symbol = `${coin}USDT`;
  const deep = await getJson<Depth>(`${FAPI}/fapi/v1/depth?symbol=${symbol}&limit=1000`);
  const top = (d: Depth) => ({ pb: Number(d.bids[0][0]), qb: Number(d.bids[0][1]), pa: Number(d.asks[0][0]), qa: Number(d.asks[0][1]) });
  const snaps: ReturnType<typeof top>[] = [top(deep)];
  const t0 = Date.now();
  for (let i = 0; i < 4; i++) {
    await sleep(450);
    try {
      snaps.push(top(await getJson<Depth>(`${FAPI}/fapi/v1/depth?symbol=${symbol}&limit=5`)));
    } catch {
      break;
    }
  }
  let ofi = 0;
  for (let n = 1; n < snaps.length; n++) {
    const c = snaps[n];
    const p = snaps[n - 1];
    ofi += (c.pb >= p.pb ? c.qb : 0) - (c.pb <= p.pb ? p.qb : 0) - (c.pa <= p.pa ? c.qa : 0) + (c.pa >= p.pa ? p.qa : 0);
  }
  const avgQ = mean(snaps.map((s) => s.qb + s.qa));
  const norm = avgQ > 0 ? ofi / avgQ : 0;
  const b0 = top(deep);
  const mid = (b0.pb + b0.pa) / 2;
  const micro = (b0.pa * b0.qb + b0.pb * b0.qa) / (b0.qb + b0.qa);
  const sizes = [10_000, 50_000, 250_000, 1_000_000];
  const buy = impact(deep.asks, mid, sizes, 1);
  const sell = impact(deep.bids, mid, sizes, -1);

  const kl = await getJson<(string | number)[][]>(`${FAPI}/fapi/v1/klines?symbol=${symbol}&interval=1h&limit=500`);
  const bars = kl.slice(0, -1).map((r) => ({ t: Number(r[0]), o: Number(r[1]), h: Number(r[2]), l: Number(r[3]), c: Number(r[4]), qv: Number(r[7]), tqv: Number(r[10]) }));
  const flow = bars.map((b) => 2 * b.tqv - b.qv);
  let acc = 0;
  const cvd = flow.map((f) => (acc += f));
  const L = 168;
  const tail = bars.slice(-L);
  const cv = cvd.slice(-L);
  const half = Math.floor(L / 2);
  const pHi1 = Math.max(...tail.slice(0, half).map((b) => b.h));
  const pHi2 = Math.max(...tail.slice(half).map((b) => b.h));
  const pLo1 = Math.min(...tail.slice(0, half).map((b) => b.l));
  const pLo2 = Math.min(...tail.slice(half).map((b) => b.l));
  const cvHi1 = Math.max(...cv.slice(0, half));
  const cvHi2 = Math.max(...cv.slice(half));
  const cvLo1 = Math.min(...cv.slice(0, half));
  const cvLo2 = Math.min(...cv.slice(half));
  let divergence = "Tidak ada divergensi: harga dan CVD searah";
  if (pHi2 > pHi1 && cvHi2 < cvHi1) divergence = "Divergensi BEARISH: harga membuat high lebih tinggi tetapi CVD lebih rendah (kenaikan kurang didukung agresor beli)";
  else if (pLo2 < pLo1 && cvLo2 > cvLo1) divergence = "Divergensi BULLISH: harga membuat low lebih rendah tetapi CVD lebih tinggi (penurunan kurang didukung agresor jual)";

  // Kyle's lambda: r_t = a + λ·flow_t ($ juta)
  let kyle: MicroData["kyle"] = null;
  try {
    const r = bars.map((b) => (b.c / b.o - 1) * 1e4);
    const x = flow.map((f) => f / 1e6);
    const fit = ols(r, [x], true);
    kyle = { lambdaBpsPerMUsd: fit.beta[1], t: fit.t[1], r2: fit.r2, n: r.length };
  } catch {
    /* singular */
  }
  const am = bars.map((b) => (b.qv > 0 ? (Math.abs(b.c / b.o - 1) * 1e4) / (b.qv / 1e6) : NaN)).filter((v) => Number.isFinite(v));
  const sweeps: MicroData["sweeps"] = [];
  for (let i = bars.length - 48; i < bars.length; i++) {
    const w = bars.slice(i - 20, i);
    const hi = Math.max(...w.map((b) => b.h));
    const lo = Math.min(...w.map((b) => b.l));
    if (bars[i].h > hi && bars[i].c < hi) sweeps.push({ t: bars[i].t, kind: "sweep high (ditolak)", level: hi });
    if (bars[i].l < lo && bars[i].c > lo) sweeps.push({ t: bars[i].t, kind: "sweep low (ditolak)", level: lo });
  }
  let liq: MicroData["liqClusters"] = null;
  try {
    const h = await liquidationHeatmap(coin, "1w", "2", ["okx", "binance", "bybit"]);
    liq = { above: h.above.slice(0, 4), below: h.below.slice(0, 4), note: "Estimasi model dari kenaikan OI & arus taker (bukan data posisi sebenarnya)" };
  } catch {
    /* heatmap gagal */
  }
  let whale: MicroData["whale"] = null;
  try {
    const snap = whaleSnapshot();
    const now = Date.now();
    let n1 = 0;
    let n6 = 0;
    let ev = 0;
    for (const e of snap.events) {
      if (e.coin.toUpperCase() !== coin) continue;
      const s = e.side === "buy" || e.side === "long" ? 1 : e.side === "sell" || e.side === "short" ? -1 : 0;
      if (!s) continue;
      ev++;
      if (now - e.t <= 3_600_000) n1 += s * e.usd;
      if (now - e.t <= 6 * 3_600_000) n6 += s * e.usd;
    }
    whale = { net1hUsd: n1, net6hUsd: n6, events: ev };
  } catch {
    /* tidak aktif */
  }
  const step = Math.ceil(L / 84);
  return {
    coin,
    symbol,
    at: Date.now(),
    mid,
    spreadBps: ((b0.pa - b0.pb) / mid) * 1e4,
    microprice: micro,
    bands: [0.001, 0.005, 0.01].map((p) => band(deep, mid, p)),
    impact: sizes.map((n, i) => ({ notional: n, buySlipBps: buy[i].slipBps, sellSlipBps: sell[i].slipBps })),
    ofi: { snapshots: snaps.length, spanMs: Date.now() - t0, cumulative: ofi, normalized: norm, reading: norm > 0.5 ? "Tekanan beli bersih (indikatif)" : norm < -0.5 ? "Tekanan jual bersih (indikatif)" : "Netral / tidak jelas" },
    cvd: { t: tail.filter((_, i) => i % step === 0).map((b) => b.t), price: tail.filter((_, i) => i % step === 0).map((b) => b.c), cvd: cv.filter((_, i) => i % step === 0), divergence },
    kyle,
    amihudBpsPerMUsd: am.length ? mean(am) : null,
    sweeps: sweeps.slice(-6),
    liqClusters: liq,
    whale,
    limitations: [
      "Order Flow Imbalance dihitung dari 5 snapshot level-1 selama ±2 detik: indikatif, bukan agregasi event L2 penuh.",
      "Imbalance & market impact adalah kondisi buku order SAAT INI (real-time) dan dapat berubah/di-spoof dalam hitungan detik.",
      "CVD & Kyle's λ dari kline 1 jam Binance Futures (volume taker agresor).",
    ],
  };
}

export async function microstructure(coinIn: string): Promise<MicroData> {
  const coin = coinIn.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/USDT$/, "");
  const r = await cached(`qmicro:${coin}`, 10_000, () => compute(coin));
  return r.value;
}
