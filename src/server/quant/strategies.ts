import { buildLeg, runPortfolio, tradesFromPos, type Leg, type PortfolioResult, type Costs } from "./backtest";
import { dailyFunding, type BarSeries, type FundingPoint } from "./data";
import { ewmaVol, logReturns, mean, rollingMean, rollingZ, std } from "./math";
import { engleGranger, fitOU } from "./stattests";

/** Definisi strategi kuantitatif. Semua sinyal hanya memakai data sampai close bar t (causal). */

export const PPY = 365;
export interface AssetData {
  coin: string;
  ser: BarSeries; // futures harian
  fund: number[]; // funding harian (jumlah pembayaran per hari), sejajar dengan ser.t
  lr: number[];
  vol: number[]; // EWMA sigma harian
}
export function prepAsset(coin: string, ser: BarSeries, fp: FundingPoint[] | null): AssetData {
  const lr = logReturns(ser.c);
  return { coin, ser, fund: fp ? dailyFunding(fp, ser.t) : new Array(ser.t.length).fill(0), lr, vol: ewmaVol(lr) };
}
const px = (a: AssetData) => ({ o: a.ser.o, h: a.ser.h, l: a.ser.l, c: a.ser.c });

export interface BuildOut {
  res: PortfolioResult;
  pos: number[];
  trades: number[];
  /** target mentah yang dipakai (untuk uji causality) */
  target: number[][];
}
export type Params = Record<string, number | string | boolean>;
export interface StrategySpec {
  id: string;
  name: string;
  family: string;
  formula: string[];
  rules: string[];
  stop: string;
  assumptions: string[];
  /** hari lookback terbesar, dipakai sebagai celah purge */
  maxLookback: (p: Params[]) => number;
}
const costMultOf = (p: Params) => (typeof p.costMult === "number" ? p.costMult : 1);
const costsOf = (c: Costs, p: Params): Costs => ({ feeBps: c.feeBps * costMultOf(p), slipBps: c.slipBps * costMultOf(p) });

/** persentil ekspanding causal dari nilai terbaru terhadap seluruh nilai sebelumnya */
function expandingPct(x: number[], minN = 120): number[] {
  const sorted: number[] = [];
  const out = new Array(x.length).fill(NaN);
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    if (!Number.isFinite(v)) continue;
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (sorted[m] < v) lo = m + 1;
      else hi = m;
    }
    if (sorted.length >= minN) out[i] = lo / sorted.length;
    sorted.splice(lo, 0, v);
  }
  return out;
}

/* =========================================================
 * 1. Time-Series Momentum + volatility targeting
 * ========================================================= */
export const TSMOM: StrategySpec = {
  id: "tsmom",
  name: "Time-Series Momentum (vol-targeted)",
  family: "Momentum Quant",
  formula: [
    "mom_t(L) = Σ_{i=t-L+1..t} ln(C_i/C_{i-1});  sinyal s_t = sign(mom_t)",
    "σ_t = EWMA(λ=0,94) dari log-return;  leverage_t = min(2, σ_target / (σ_t·√365))",
    "bobot w_t = s_t · leverage_t  (diputuskan di close t, dieksekusi di open t+1)",
  ],
  rules: [
    "Long bila momentum L hari positif, short bila negatif (long-only bila diaktifkan).",
    "Filter rezim: datar bila persentil volatilitas ekspanding > 95% (volatilitas ekstrem).",
    "Funding perpetual dibayar/diterima sesuai posisi (data funding historis nyata).",
  ],
  stop: "Stop loss % dari harga entry, dihitung intrabar dengan high/low; gap melewati stop dieksekusi di open.",
  assumptions: ["Eksekusi di open bar berikutnya + slippage; biaya per sisi dari input.", "Satu aset futures perpetual USDT, tanpa batas likuiditas/market impact (ukuran kecil)."],
  maxLookback: (ps) => Math.max(...ps.map((p) => Number(p.L))) + 25,
};
export function buildTsmom(a: AssetData, p: Params, cost: Costs): BuildOut {
  const L = Number(p.L);
  const vt = Number(p.vt);
  const stop = Number(p.stop ?? 0);
  const longOnly = p.longOnly === true;
  const regime = p.regime !== false;
  const T = a.lr.length;
  const pct = regime ? expandingPct(a.vol) : [];
  const cum = [0];
  for (let i = 1; i < T; i++) cum.push(cum[i - 1] + a.lr[i]);
  const target = new Array(T).fill(0);
  for (let t = L + 25; t < T; t++) {
    const mom = cum[t] - cum[t - L];
    let s = mom > 0 ? 1 : mom < 0 ? -1 : 0;
    if (longOnly && s < 0) s = 0;
    const sig = a.vol[t] * Math.sqrt(PPY);
    const lev = vt > 0 && sig > 0 ? Math.min(2, vt / sig) : 1;
    if (regime && pct[t] > 0.95) s = 0;
    target[t] = s * lev;
  }
  const leg = buildLeg(px(a), target, a.fund, stop);
  const res = runPortfolio([leg], costsOf(cost, p));
  return { res, pos: leg.pos, trades: tradesFromPos(leg.pos, res.r), target: [target] };
}
export const TSMOM_GRID: Params[] = [20, 40, 60, 90, 120, 180].map((L) => ({ L, vt: 0.3, stop: 0.15, longOnly: false, regime: true }));

/* =========================================================
 * 2. Cross-Sectional Momentum & Rotation
 * ========================================================= */
export interface PanelData {
  t: number[];
  coins: string[];
  o: number[][];
  c: number[][];
  qv: number[][];
  fund: number[][];
  lr: number[][];
}
export function buildPanel(assets: AssetData[]): PanelData {
  const set = new Set<number>();
  for (const a of assets) for (const t of a.ser.t) set.add(t);
  const t = [...set].sort((x, y) => x - y);
  const pos = new Map(t.map((x, i) => [x, i]));
  const mk = (f: (a: AssetData, i: number) => number) =>
    assets.map((a) => {
      const arr = new Array(t.length).fill(NaN);
      a.ser.t.forEach((x, i) => (arr[pos.get(x)!] = f(a, i)));
      return arr;
    });
  const c = mk((a, i) => a.ser.c[i]);
  return {
    t,
    coins: assets.map((a) => a.coin),
    o: mk((a, i) => a.ser.o[i]),
    c,
    qv: mk((a, i) => a.ser.qv[i]),
    fund: mk((a, i) => a.fund[i]).map((r) => r.map((x) => (Number.isFinite(x) ? x : 0))),
    lr: c.map((row) => row.map((v, i) => (i > 0 && Number.isFinite(v) && Number.isFinite(row[i - 1]) ? Math.log(v / row[i - 1]) : 0))),
  };
}
export const XSMOM: StrategySpec = {
  id: "xsmom",
  name: "Cross-Sectional Momentum (market-neutral)",
  family: "Momentum Quant",
  formula: [
    "skor_i = Σ_{s=t-skip-L+1..t-skip} ln(C_s/C_{s-1})  (momentum L hari, melewati 'skip' hari terakhir)",
    "long kuantil atas q, short kuantil bawah q; bobot ∝ 1/σ_i, gross 1 (dollar-neutral)",
    "leverage portofolio = min(2, σ_target / σ̂_p) dengan σ̂_p dari 60 hari terakhir bobot yang sama",
  ],
  rules: ["Rebalance tiap R hari; universe titik-waktu: 20 aset teratas menurut volume quote rata-rata 30 hari (hanya aset yang sudah listing ≥ L+skip+30 hari).", "Funding tiap aset dibayar/diterima sesuai posisi."],
  stop: "Tanpa stop intrabar; kontrol risiko lewat vol-targeting dan diversifikasi.",
  assumptions: ["Bobot dijaga konstan antar rebalance (biaya drift diabaikan).", "SURVIVORSHIP BIAS: pair yang sudah delisting tidak tersedia di API sehingga universe hanya berisi aset yang masih hidup; hasil cenderung terlalu optimistis untuk sisi long."],
  maxLookback: (ps) => Math.max(...ps.map((p) => Number(p.L) + Number(p.skip))) + 35,
};
export function buildXsmom(pn: PanelData, p: Params, cost: Costs): BuildOut {
  const L = Number(p.L);
  const skip = Number(p.skip ?? 0);
  const R = Number(p.R ?? 7);
  const q = Number(p.q ?? 0.3);
  const vt = Number(p.vt ?? 0.3);
  const K = 20;
  const mode = String(p.mode ?? "neutral");
  const N = Number(p.N ?? 5);
  const T = pn.t.length;
  const A = pn.coins.length;
  const target: number[][] = Array.from({ length: A }, () => new Array(T).fill(0));
  const cum = pn.lr.map((row) => {
    const c = [0];
    for (let i = 1; i < T; i++) c.push(c[i - 1] + row[i]);
    return c;
  });
  const first = pn.c.map((row) => row.findIndex((v) => Number.isFinite(v)));
  const btc = pn.coins.indexOf("BTC");
  const sma100 = btc >= 0 ? rollingMean(pn.c[btc].map((v) => (Number.isFinite(v) ? v : 0)), 100) : [];
  let cur = new Array(A).fill(0);
  for (let t = L + skip + 35; t < T; t++) {
    if ((t - (L + skip + 35)) % R === 0) {
      const el: { i: number; sc: number; vol: number; v30: number }[] = [];
      for (let i = 0; i < A; i++) {
        if (first[i] < 0 || t - first[i] < L + skip + 30 || !Number.isFinite(pn.c[i][t])) continue;
        let ok = true;
        for (let s = t - 29; s <= t; s++) if (!Number.isFinite(pn.c[i][s])) ok = false;
        if (!ok) continue;
        const sc = cum[i][t - skip] - cum[i][t - skip - L];
        const vol = std(pn.lr[i].slice(t - 29, t + 1));
        const v30 = mean(pn.qv[i].slice(t - 29, t + 1));
        if (vol > 0) el.push({ i, sc: mode === "rotation" && btc >= 0 ? sc - (cum[btc][t - skip] - cum[btc][t - skip - L]) : sc, vol, v30 });
      }
      const uni = [...el].sort((a, b) => b.v30 - a.v30).slice(0, K);
      const w = new Array(A).fill(0);
      if (uni.length >= 6) {
        const ranked = [...uni].sort((a, b) => b.sc - a.sc);
        if (mode === "rotation") {
          const riskOn = btc >= 0 && pn.c[btc][t] > sma100[t];
          if (riskOn) {
            const top = ranked.slice(0, N);
            const inv = top.map((x) => 1 / x.vol);
            const s = inv.reduce((a, b) => a + b, 0);
            top.forEach((x, k) => (w[x.i] = inv[k] / s));
          }
        } else {
          const nq = Math.max(1, Math.floor(uni.length * q));
          const longs = ranked.slice(0, nq);
          const shorts = ranked.slice(-nq);
          const il = longs.map((x) => 1 / x.vol);
          const is = shorts.map((x) => 1 / x.vol);
          const sl = il.reduce((a, b) => a + b, 0);
          const ss = is.reduce((a, b) => a + b, 0);
          longs.forEach((x, k) => (w[x.i] = (0.5 * il[k]) / sl));
          shorts.forEach((x, k) => (w[x.i] = (-0.5 * is[k]) / ss));
        }
        // vol-targeting dari 60 hari terakhir bobot yang sama
        const pr: number[] = [];
        for (let s = t - 59; s <= t; s++) {
          let x = 0;
          for (let i = 0; i < A; i++) if (w[i] !== 0) x += w[i] * pn.lr[i][s];
          pr.push(x);
        }
        const sig = std(pr) * Math.sqrt(PPY);
        const lev = sig > 0 && vt > 0 ? Math.min(2, vt / sig) : 1;
        for (let i = 0; i < A; i++) w[i] *= lev;
      }
      cur = w;
    }
    for (let i = 0; i < A; i++) target[i][t] = cur[i];
  }
  const legs: Leg[] = [];
  for (let i = 0; i < A; i++) {
    const o = pn.o[i];
    const c = pn.c[i];
    const clean = (arr: number[]) => arr.map((v) => (Number.isFinite(v) ? v : 1));
    legs.push(buildLeg({ o: clean(o), h: clean(c), l: clean(c), c: clean(c) }, target[i], pn.fund[i], 0));
    // celah NaN (belum listing) tidak menghasilkan return
    const L2 = legs[i];
    for (let t = 0; t < T; t++) {
      if (!Number.isFinite(o[t]) || !Number.isFinite(c[t]) || (t > 0 && !Number.isFinite(c[t - 1]))) {
        L2.gap[t] = 0;
        L2.intra[t] = 0;
      }
    }
  }
  const res = runPortfolio(legs, costsOf(cost, p));
  // "trade" = periode rebalance
  const trades: number[] = [];
  let acc = 1;
  for (let t = L + skip + 36; t < T; t++) {
    acc *= 1 + res.r[t];
    if ((t - (L + skip + 35)) % R === 0) {
      trades.push(acc - 1);
      acc = 1;
    }
  }
  const gross = new Array(T).fill(0);
  for (let t = 0; t < T; t++) gross[t] = legs.reduce((s, l) => s + Math.abs(l.pos[t]), 0);
  return { res, pos: gross.map((g, t) => (g > 0 ? Math.sign(res.r[t]) || 1 : 0)), trades, target };
}
export const XSMOM_GRID: Params[] = [14, 28, 56, 90].flatMap((L) => [0, 3].map((skip) => ({ L, skip, R: 7, q: 0.3, vt: 0.3, mode: "neutral" })));
export const ROTATION_GRID: Params[] = [14, 28, 56, 90].flatMap((L) => [3, 5].map((N) => ({ L, skip: 0, R: 7, N, vt: 0, mode: "rotation" })));
export const ROTATION: StrategySpec = {
  ...XSMOM,
  id: "rotation",
  name: "Momentum Rotation (kekuatan relatif vs BTC)",
  formula: ["RS_i = momentum_i(L) − momentum_BTC(L)", "long N aset RS tertinggi, bobot ∝ 1/σ_i, hanya bila close BTC > SMA100 (risk-on); selain itu tunai"],
  rules: ["Rebalance mingguan; long-only; keluar ke tunai saat BTC di bawah SMA100.", "Universe titik-waktu 20 aset teratas menurut volume."],
};

/* =========================================================
 * 3. Statistical Arbitrage (pairs, kointegrasi)
 * ========================================================= */
export const PAIRS: StrategySpec = {
  id: "pairs",
  name: "Statistical Arbitrage — Pairs (Engle–Granger + OU)",
  family: "Statistical Arbitrage",
  formula: [
    "ln Y_t = α + β ln X_t + ε_t  (OLS pada jendela W hari terakhir, dihitung ulang tiap 20 hari)",
    "spread_t = ln Y_t − α − β ln X_t;  z_t = (spread_t − μ_W)/σ_W",
    "OU: s_t = a + φ s_{t-1} + e → θ = −ln φ,  half-life = ln2/θ",
    "bobot: Y = s/(1+|β|), X = −s·β/(1+|β|)  (gross 1, hedge-ratio β)",
  ],
  rules: [
    "Gate: hanya trading bila uji ADF residual (Engle–Granger) menolak unit root pada 10%, β>0,2, dan half-life 1–60 hari (semua diestimasi pada jendela W, tanpa data masa depan).",
    "Masuk saat |z| ≥ z_entry (short spread bila z>0, long bila z<0); keluar saat z melewati z_exit; stop saat |z| ≥ 4; stop waktu 3×half-life.",
  ],
  stop: "Stop z-score 4σ dan stop waktu 3×half-life; tidak ada stop intrabar.",
  assumptions: ["Kedua kaki futures perpetual USDT dengan funding historis nyata.", "Pasangan dipilih pengguna/pemindai; memilih pasangan setelah melihat hasil menimbulkan selection bias (DSR memperhitungkan jumlah percobaan)."],
  maxLookback: (ps) => Math.max(...ps.map((p) => Number(p.W))) + 20,
};
interface Calib {
  at: number;
  alpha: number;
  beta: number;
  mu: number;
  sigma: number;
  half: number;
  gate: boolean;
  tau: number;
}
const calibCache = new WeakMap<AssetData, Map<string, Calib[]>>();
export function pairCalibrations(y: AssetData, x: AssetData, W: number): Calib[] {
  let m = calibCache.get(y);
  if (!m) calibCache.set(y, (m = new Map()));
  const key = `${x.coin}:${W}:${y.ser.t.length}:${x.ser.t.length}`;
  const hit = m.get(key);
  if (hit) return hit;
  const T = Math.min(y.ser.t.length, x.ser.t.length);
  const ly = y.ser.c.map(Math.log);
  const lx = x.ser.c.map(Math.log);
  const out: Calib[] = [];
  for (let t = W; t < T; t += 20) {
    const wy = ly.slice(t - W + 1, t + 1);
    const wx = lx.slice(t - W + 1, t + 1);
    try {
      const eg = engleGranger(wy, wx);
      const ou = fitOU(eg.spread);
      const sd = std(eg.spread);
      const gate = eg.adf.tau < eg.adf.crit.p10 && eg.beta > 0.2 && ou.meanReverting && ou.halfLife >= 1 && ou.halfLife <= 60 && sd > 0;
      out.push({ at: t, alpha: eg.alpha, beta: eg.beta, mu: mean(eg.spread), sigma: sd, half: ou.halfLife, gate, tau: eg.adf.tau });
    } catch {
      out.push({ at: t, alpha: 0, beta: 1, mu: 0, sigma: 1, half: Infinity, gate: false, tau: 0 });
    }
  }
  m.set(key, out);
  return out;
}
export function buildPairs(y: AssetData, x: AssetData, p: Params, cost: Costs): BuildOut {
  const W = Number(p.W);
  const zin = Number(p.zin);
  const zout = Number(p.zout);
  const T = Math.min(y.ser.t.length, x.ser.t.length);
  // sejajarkan kedua seri pada ekor yang sama (mulai bersama)
  const oy = y.ser.t.length - T;
  const ox = x.ser.t.length - T;
  const cal = pairCalibrations(y, x, W);
  const ly = y.ser.c.map(Math.log);
  const lx = x.ser.c.map(Math.log);
  const ty = new Array(T).fill(0);
  const tx = new Array(T).fill(0);
  let side = 0;
  let held = 0;
  let ci = -1;
  for (let t = W; t < T; t++) {
    while (ci + 1 < cal.length && cal[ci + 1].at <= t) ci++;
    const c = ci >= 0 ? cal[ci] : null;
    if (!c) continue;
    const z = (ly[oy + t] - c.alpha - c.beta * lx[ox + t] - c.mu) / c.sigma;
    if (side !== 0) {
      held++;
      const maxHold = Math.min(60, Math.ceil(3 * c.half));
      const exit = (side > 0 && z >= -zout) || (side < 0 && z <= zout) || Math.abs(z) >= 4 || held >= maxHold || !c.gate;
      if (exit) side = 0;
    }
    if (side === 0 && c.gate) {
      if (z <= -zin) (side = 1), (held = 0);
      else if (z >= zin) (side = -1), (held = 0);
    }
    if (side !== 0) {
      ty[t] = side / (1 + Math.abs(c.beta));
      tx[t] = (-side * c.beta) / (1 + Math.abs(c.beta));
    }
  }
  // buat leg pada indeks bersama (T bar terakhir dari masing-masing)
  const slice = (a: AssetData, off: number): AssetData => ({
    ...a,
    ser: { ...a.ser, t: a.ser.t.slice(off), o: a.ser.o.slice(off), h: a.ser.h.slice(off), l: a.ser.l.slice(off), c: a.ser.c.slice(off), qv: a.ser.qv.slice(off), tqv: a.ser.tqv ? a.ser.tqv.slice(off) : null },
    fund: a.fund.slice(off),
  });
  const Y = slice(y, oy);
  const X = slice(x, ox);
  const legs = [buildLeg(px(Y), ty, Y.fund, 0), buildLeg(px(X), tx, X.fund, 0)];
  const res = runPortfolio(legs, costsOf(cost, p));
  const pos = ty.map((v, t) => Math.sign(legs[0].pos[t] || v));
  return { res, pos: legs[0].pos.map((v) => Math.sign(v)), trades: tradesFromPos(legs[0].pos, res.r), target: [ty, tx] };
}
export const PAIRS_GRID: Params[] = [120, 250].flatMap((W) => [1.5, 2, 2.5].flatMap((zin) => [0, 0.5].map((zout) => ({ W, zin, zout }))));

/* =========================================================
 * 4. Carry: funding-rate arbitrage / delta-neutral (spot long + perp short)
 * ========================================================= */
export const CARRY: StrategySpec = {
  id: "carry",
  name: "Funding Carry — Delta-Neutral (long spot + short perp)",
  family: "Market Neutral & Carry",
  formula: [
    "APR_t = (rata-rata funding harian N hari terakhir) × 365",
    "PnL harian = −(ret_perp) + ret_spot  [konvergensi basis]  + funding diterima  − biaya",
    "modal = 1 + 1/L  (spot 1× + margin perp 1/L);  hasil dinormalkan terhadap modal",
  ],
  rules: ["Masuk bila APR_t ≥ ambang masuk; keluar bila APR_t < 0 (histeresis).", "Posisi short perp menerima funding bila funding positif dan membayar bila negatif (data funding historis nyata)."],
  stop: "Tanpa stop harga (delta-neutral); keluar otomatis saat funding rata-rata negatif.",
  assumptions: ["Spot dan perp dieksekusi serentak di open bar berikutnya; empat sisi biaya per siklus.", "Risiko tidak dimodelkan: likuidasi kaki perp saat lonjakan harga ekstrem, risiko kontrapihak/transfer, dan basis dated-futures (hanya perpetual)."],
  maxLookback: (ps) => Math.max(...ps.map((p) => Number(p.N))) + 5,
};
export interface CarryData {
  spot: AssetData;
  perp: AssetData;
}
export function buildCarry(d: CarryData, p: Params, cost: Costs): BuildOut {
  const N = Number(p.N);
  const entry = Number(p.entryApr);
  const L = Number(p.lev ?? 3);
  const sp = d.spot;
  const pp = d.perp;
  // sejajarkan pada timestamp umum
  const idxP = new Map(pp.ser.t.map((t, i) => [t, i]));
  const common: { i: number; j: number }[] = [];
  sp.ser.t.forEach((t, i) => {
    const j = idxP.get(t);
    if (j !== undefined) common.push({ i, j });
  });
  const T = common.length;
  const cut = (a: AssetData, idx: number[]): { o: number[]; h: number[]; l: number[]; c: number[]; f: number[] } => ({
    o: idx.map((k) => a.ser.o[k]),
    h: idx.map((k) => a.ser.h[k]),
    l: idx.map((k) => a.ser.l[k]),
    c: idx.map((k) => a.ser.c[k]),
    f: idx.map((k) => a.fund[k]),
  });
  const S = cut(sp, common.map((x) => x.i));
  const P = cut(pp, common.map((x) => x.j));
  const fm = rollingMean(P.f, N);
  const w = 1 / (1 + 1 / L);
  const tS = new Array(T).fill(0);
  const tP = new Array(T).fill(0);
  let on = false;
  for (let t = N; t < T; t++) {
    const apr = fm[t] * 365;
    if (!on && apr >= entry) on = true;
    else if (on && apr < 0) on = false;
    if (on) {
      tS[t] = w;
      tP[t] = -w;
    }
  }
  const legs = [buildLeg({ o: S.o, h: S.h, l: S.l, c: S.c }, tS, null, 0), buildLeg({ o: P.o, h: P.h, l: P.l, c: P.c }, tP, P.f, 0)];
  const res = runPortfolio(legs, costsOf(cost, p));
  return { res, pos: legs[0].pos, trades: tradesFromPos(legs[0].pos, res.r), target: [tS, tP] };
}
export const CARRY_GRID: Params[] = [7, 14, 30].flatMap((N) => [0.05, 0.1, 0.15].map((entryApr) => ({ N, entryApr, lev: 3 })));

/* =========================================================
 * 5. Order-flow (CVD / taker imbalance)
 * ========================================================= */
export const CVD: StrategySpec = {
  id: "cvd",
  name: "Order Flow — Taker Imbalance (CVD z-score)",
  family: "Market Microstructure",
  formula: ["imb_t = (V_takerbuy − V_takersell)/V_total  (dari klines futures)", "z_t = (mean_N(imb) − μ_90)/σ_90  (rolling, causal)", "long bila z ≥ θ, short bila z ≤ −θ, ukuran vol-targeted"],
  rules: ["Masuk saat |z| ≥ θ; keluar saat |z| < θ/2 (histeresis).", "Funding dibayar/diterima sesuai posisi."],
  stop: "Stop % intrabar.",
  assumptions: ["Aliran taker dari data kline Binance Futures (volume agresor), bukan buku order lengkap."],
  maxLookback: (ps) => Math.max(...ps.map((p) => Number(p.N))) + 90,
};
export function buildCvd(a: AssetData, p: Params, cost: Costs): BuildOut {
  const N = Number(p.N);
  const th = Number(p.th);
  const vt = Number(p.vt ?? 0.25);
  const stop = Number(p.stop ?? 0.1);
  const T = a.lr.length;
  if (!a.ser.tqv) throw new Error("Data taker-buy tidak tersedia");
  const imb = a.ser.tqv.map((v, i) => (a.ser.qv[i] > 0 ? (2 * v - a.ser.qv[i]) / a.ser.qv[i] : 0));
  const z = rollingZ(rollingMean(imb, N).map((v) => (Number.isFinite(v) ? v : 0)), 90);
  const target = new Array(T).fill(0);
  let side = 0;
  for (let t = N + 90; t < T; t++) {
    if (side === 0) side = z[t] >= th ? 1 : z[t] <= -th ? -1 : 0;
    else if (Math.abs(z[t]) < th / 2 || Math.sign(z[t]) !== side) side = z[t] >= th ? 1 : z[t] <= -th ? -1 : 0;
    const sig = a.vol[t] * Math.sqrt(PPY);
    target[t] = side * (sig > 0 ? Math.min(2, vt / sig) : 1);
  }
  const leg = buildLeg(px(a), target, a.fund, stop);
  const res = runPortfolio([leg], costsOf(cost, p));
  return { res, pos: leg.pos, trades: tradesFromPos(leg.pos, res.r), target: [target] };
}
export const CVD_GRID: Params[] = [5, 10, 20].flatMap((N) => [0.5, 1].map((th) => ({ N, th, vt: 0.25, stop: 0.1 })));
