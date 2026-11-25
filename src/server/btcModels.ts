/**
 * Model harga & metrik on-chain Bitcoin dihitung sendiri dari data harian gratis Coin Metrics Community.
 * Semua rumus terbuka; lihat komentar tiap model.
 */

const CM =
  "https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc&frequency=1d&page_size=10000&start_time=2010-07-18&metrics=" +
  "PriceUSD,CapMVRVCur,CapMrktCurUSD,SplyCur,IssTotNtv,IssTotUSD,HashRate,AdrActCnt,TxCnt,FeeTotNtv,FlowInExUSD,FlowOutExUSD,SplyExNtv";

const GENESIS = Date.UTC(2009, 0, 3);
const DAY = 86_400_000;

export interface BtcSeries {
  /** Detik UNIX per hari */
  t: number[];
  price: (number | null)[];
  realized: (number | null)[];
  mvrv: (number | null)[];
  mvrvZ: (number | null)[];
  nupl: (number | null)[];
  puell: (number | null)[];
  mayer: (number | null)[];
  sma200d: (number | null)[];
  sma200w: (number | null)[];
  /** Kenaikan bulanan 200W MA dalam % (untuk heatmap 200W) */
  sma200wGrowth: (number | null)[];
  pi111: (number | null)[];
  pi350x2: (number | null)[];
  s2f: (number | null)[];
  s2fModel: (number | null)[];
  powerLaw: (number | null)[];
  plSupport: (number | null)[];
  plTop: (number | null)[];
  /** Pusat regresi rainbow (log); band = pusat x faktor */
  rainbow: (number | null)[];
  hashrate: (number | null)[];
  hash30: (number | null)[];
  hash60: (number | null)[];
  active: (number | null)[];
  txs: (number | null)[];
  feesBtc: (number | null)[];
  issuanceBtc: (number | null)[];
  flowIn: (number | null)[];
  flowOut: (number | null)[];
  exBalance: (number | null)[];
  supply: (number | null)[];
  /** Parameter model yang dipakai, untuk ditampilkan */
  params: { plA: number; plB: number; plResLo: number; plResHi: number; rbA: number; rbB: number; rbBand: number };
}

type Row = Record<string, string | null>;

const num = (v: string | null | undefined) => {
  const n = v == null ? NaN : Number(v);
  return Number.isFinite(n) ? n : null;
};

function sma(values: (number | null)[], n: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  let sum = 0;
  let count = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v != null) {
      sum += v;
      count++;
    }
    if (i >= n) {
      const old = values[i - n];
      if (old != null) {
        sum -= old;
        count--;
      }
    }
    if (i >= n - 1 && count === n) out[i] = sum / n;
  }
  return out;
}

function rollingSum(values: (number | null)[], n: number) {
  const m = sma(values, n);
  return m.map((v) => (v == null ? null : v * n));
}

/** Regresi linear sederhana y = a + b x */
function fit(xs: number[], ys: number[]) {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
  }
  const b = sxy / sxx;
  return { a: my - b * mx, b };
}

function quantile(sorted: number[], q: number) {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

const round = (v: number | null, digits = 5) => (v == null || !Number.isFinite(v) ? null : Number(v.toPrecision(digits)));

export async function loadBtcSeries(): Promise<BtcSeries> {
  const res = await fetch(CM, { cache: "no-store", signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`Coin Metrics menjawab ${res.status}`);
  const rows = ((await res.json()) as { data: Row[] }).data;

  const ms = rows.map((r) => Date.parse(String(r.time)));
  const days = ms.map((m) => (m - GENESIS) / DAY);
  const price = rows.map((r) => num(r.PriceUSD));
  const mvrv = rows.map((r) => num(r.CapMVRVCur));
  const mcap = rows.map((r) => num(r.CapMrktCurUSD));
  const supply = rows.map((r) => num(r.SplyCur));
  const issNtv = rows.map((r) => num(r.IssTotNtv));
  const issUsd = rows.map((r) => num(r.IssTotUSD));
  const hash = rows.map((r) => num(r.HashRate));

  // Realized price = harga / MVRV. Realized cap = market cap / MVRV.
  const realized = price.map((p, i) => (p != null && mvrv[i] ? p / mvrv[i]! : null));
  const realizedCap = mcap.map((m, i) => (m != null && mvrv[i] ? m / mvrv[i]! : null));

  // MVRV Z-score = (market cap - realized cap) / simpangan baku market cap sepanjang sejarah sampai hari itu.
  const mvrvZ: (number | null)[] = [];
  let s1 = 0;
  let s2 = 0;
  let k = 0;
  for (let i = 0; i < rows.length; i++) {
    const m = mcap[i];
    if (m != null) {
      s1 += m;
      s2 += m * m;
      k++;
    }
    const sd = k > 1 ? Math.sqrt(Math.max(s2 / k - (s1 / k) ** 2, 0)) : 0;
    mvrvZ.push(m != null && realizedCap[i] != null && sd > 0 ? (m - realizedCap[i]!) / sd : null);
  }

  const nupl = mvrv.map((v) => (v ? 1 - 1 / v : null));
  // Puell multiple = nilai penerbitan harian USD / rata-rata 365 hari.
  const iss365 = sma(issUsd, 365);
  const puell = issUsd.map((v, i) => (v != null && iss365[i] ? v / iss365[i]! : null));

  const sma200d = sma(price, 200);
  const sma200w = sma(price, 1400);
  const mayer = price.map((p, i) => (p != null && sma200d[i] ? p / sma200d[i]! : null));
  const sma200wGrowth = sma200w.map((v, i) => (v != null && i >= 30 && sma200w[i - 30] ? (v / sma200w[i - 30]! - 1) * 100 : null));

  // Pi Cycle Top: 111DMA memotong ke atas 2 x 350DMA menandai puncak siklus.
  const pi111 = sma(price, 111);
  const pi350x2 = sma(price, 350).map((v) => (v == null ? null : v * 2));

  // Stock-to-Flow: stok / penerbitan setahun. Model PlanB: harga = e^-1.84 * S2F^3.36, dihaluskan 463 hari.
  const flow365 = rollingSum(issNtv, 365);
  const s2fRaw = supply.map((s, i) => (s != null && flow365[i] ? s / flow365[i]! : null));
  const s2f = sma(s2fRaw, 463).map((v, i) => v ?? s2fRaw[i]);
  const s2fModel = s2f.map((v) => (v ? Math.exp(-1.84) * v ** 3.36 : null));

  // Power law: log10(harga) = a + b log10(hari sejak genesis). Pita = kuantil 2% & 98% residu.
  const xs: number[] = [];
  const ys: number[] = [];
  price.forEach((p, i) => {
    if (p && p > 0 && days[i] > 0) {
      xs.push(Math.log10(days[i]));
      ys.push(Math.log10(p));
    }
  });
  const pl = fit(xs, ys);
  const residuals = xs.map((x, i) => ys[i] - (pl.a + pl.b * x)).sort((a, b) => a - b);
  const resLo = quantile(residuals, 0.02);
  const resHi = quantile(residuals, 0.98);
  const powerLaw = days.map((d) => 10 ** (pl.a + pl.b * Math.log10(d)));
  const plSupport = days.map((d) => 10 ** (pl.a + resLo + pl.b * Math.log10(d)));
  const plTop = days.map((d) => 10 ** (pl.a + resHi + pl.b * Math.log10(d)));

  // Rainbow: regresi log10(harga) terhadap ln(hari). 9 pita dengan jarak sama di ruang log.
  const lnx = xs.map((x) => Math.log(10 ** x));
  const rb = fit(lnx, ys);
  const rbRes = lnx.map((x, i) => ys[i] - (rb.a + rb.b * x)).sort((a, b) => a - b);
  const rbBand = (quantile(rbRes, 0.995) - quantile(rbRes, 0.005)) / 8;
  const rainbow = days.map((d) => 10 ** (rb.a + rb.b * Math.log(d)));

  return {
    t: ms.map((m) => Math.floor(m / 1000)),
    price: price.map((v) => round(v, 7)),
    realized: realized.map((v) => round(v)),
    mvrv: mvrv.map((v) => round(v, 4)),
    mvrvZ: mvrvZ.map((v) => round(v, 4)),
    nupl: nupl.map((v) => round(v, 4)),
    puell: puell.map((v) => round(v, 4)),
    mayer: mayer.map((v) => round(v, 4)),
    sma200d: sma200d.map((v) => round(v)),
    sma200w: sma200w.map((v) => round(v)),
    sma200wGrowth: sma200wGrowth.map((v) => round(v, 3)),
    pi111: pi111.map((v) => round(v)),
    pi350x2: pi350x2.map((v) => round(v)),
    s2f: s2f.map((v) => round(v, 4)),
    s2fModel: s2fModel.map((v) => round(v)),
    powerLaw: powerLaw.map((v) => round(v)),
    plSupport: plSupport.map((v) => round(v)),
    plTop: plTop.map((v) => round(v)),
    rainbow: rainbow.map((v) => round(v)),
    hashrate: hash.map((v) => round(v == null ? null : v / 1e6, 4)),
    hash30: sma(hash, 30).map((v) => round(v == null ? null : v / 1e6, 4)),
    hash60: sma(hash, 60).map((v) => round(v == null ? null : v / 1e6, 4)),
    active: rows.map((r) => num(r.AdrActCnt)),
    txs: rows.map((r) => num(r.TxCnt)),
    feesBtc: rows.map((r) => round(num(r.FeeTotNtv), 4)),
    issuanceBtc: issNtv.map((v) => round(v, 5)),
    flowIn: rows.map((r) => round(num(r.FlowInExUSD), 4)),
    flowOut: rows.map((r) => round(num(r.FlowOutExUSD), 4)),
    exBalance: rows.map((r) => round(num(r.SplyExNtv), 6)),
    supply: supply.map((v) => round(v, 8)),
    params: {
      plA: pl.a,
      plB: pl.b,
      plResLo: resLo,
      plResHi: resHi,
      rbA: rb.a,
      rbB: rb.b,
      rbBand,
    },
  };
}
