import { analyzeCoin } from "../analysis";
import { cached } from "../cache";
import { evaluate } from "./backtest";
import { fundingHistory, futuresHistory, openInterestLong, pool, currentUniverse, type OiLong, type Provenance } from "./data";
import { onchainProbe } from "./onchain";
import { corr, ewmaVol, logReturns, mean, rollingMean, rollingZ, std } from "./math";
import { prepAsset, PPY, type AssetData } from "./strategies";
import { analyzeVol, type VolAnalysis } from "./vol";
import { fitHmm2, type HmmFit } from "./hmm";
import { kalmanTrend } from "./kalman";
import { expectedShortfall, stressScale } from "./risk";
import { brierSkill, ece, effectiveFactors, posteriorEdge } from "./calibration";

/**
 * Keputusan Quant per koin. Faktor causal → bobot dinamis dari IC bergulir (tanpa data masa depan) dengan penalti korelasi
 * (anti double-counting) → skor komposit → kalibrasi probabilitas dari hasil historis nyata → ukuran posisi berbasis risiko.
 */

const H = 5; // horizon (hari)
const COST_RT = 0.0014; // biaya pulang-pergi konservatif (fee+slippage+funding rata-rata) sebagai pecahan

export interface FactorView {
  id: string;
  name: string;
  z: number;
  ic: number | null;
  icT: number | null;
  weight: number;
  note: string;
}
export interface Calib {
  bucket: string;
  n: number;
  nEff: number;
  /** win-rate setelah shrinkage ke 50% (prior 'tidak ada edge', kekuatan 120 sampel efektif) */
  winRate: number;
  rawWinRate: number;
  rawExpectancy: number;
  ciLow: number;
  ciHigh: number;
  expectancy: number;
  expectancySe: number;
  avgWin: number;
  avgLoss: number;
  /** peluang posterior expectancy > 0 (normal-normal, prior rata-rata 0 dan simpangan 1% per sinyal); bukan p-value */
  pEdge?: number;
}
export interface QuantDecision {
  coin: string;
  at: number;
  stale?: boolean;
  horizonDays: number;
  decision: "LONG" | "SHORT" | "WAIT";
  /** signifikan: batas bawah CI95 win-rate > 50% dan t(expectancy) ≥ 2; indikatif: edge positif tetapi belum signifikan */
  evidenceLevel: "signifikan" | "indikatif" | "tidak-ada";
  composite: number;
  confidence: number | null;
  calibrated: Calib | null;
  calibrationTable: Calib[];
  price: number;
  levels: { entry: number; sl: number; tp: number[]; rr: number[]; slPct: number } | null;
  sizing: { riskPctEquity: number; positionPctEquity: number; kellyFull: number; kellyUsed: number; volCapPct: number; stressScale?: number; note: string } | null;
  /** HMM dua keadaan: peluang rezim bergejolak sekarang (filter causal). supported=false bila data tidak mendukung dua rezim. */
  /** expected shortfall historis 5% (rata-rata return harian di 5% hari terburuk, negatif) dan VaR-nya */
  tail?: { es5: number; es1: number } | null;
  hmm?: { supported: boolean; pStressNow: number; calmSigmaAnnPct: number; stressSigmaAnnPct: number; stressExpectedDays: number; calmShare: number } | null;
  /** validasi probabilitas di data uji kronologis (60/40 dengan purge): Brier skill > 0 berarti lebih baik dari tebakan dasar */
  validation?: { nTrain: number; nTest: number; brier: number; brierBase: number; skill: number; ece: number } | null;
  /** faktor aktif vs faktor independen efektif (rasio partisipasi nilai eigen korelasi): menunjukkan redundansi sinyal */
  redundancy?: { active: number; effective: number } | null;
  factors: FactorView[];
  regime: VolAnalysis;
  evidence: { bullish: string[]; bearish: string[]; contradictions: string[]; whyWait: string[] };
  technical: { decision: string; confidence: number | null; validity: string } | null;
  sampleBars: number;
  firstDate: number;
  provenance: Provenance[];
  dataStatus: { item: string; status: "real-time" | "delayed" | "terbatas" | "unavailable"; note: string }[];
  warnings: string[];
  disclaimer: string;
}

function wilson(k: number, n: number) {
  if (n <= 0) return { lo: 0, hi: 1 };
  const z = 1.96;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n);
  const m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return { lo: (c - m) / d, hi: (c + m) / d };
}

/** korelasi + t-stat Newey–West (lag h-1) untuk return forward yang tumpang-tindih */
export function icStat(x: number[], y: number[], h: number): { ic: number; t: number; n: number } {
  const idx: number[] = [];
  for (let i = 0; i < x.length; i++) if (Number.isFinite(x[i]) && Number.isFinite(y[i])) idx.push(i);
  const xs = idx.map((i) => x[i]);
  const ys = idx.map((i) => y[i]);
  const n = xs.length;
  if (n < 30) return { ic: NaN, t: NaN, n };
  const mx = mean(xs);
  const my = mean(ys);
  const sx = std(xs);
  const sy = std(ys);
  if (!(sx > 0 && sy > 0)) return { ic: 0, t: 0, n };
  const u = xs.map((v, i) => ((v - mx) / sx) * ((ys[i] - my) / sy));
  const ic = mean(u);
  let v0 = u.reduce((s, a) => s + (a - ic) ** 2, 0) / n;
  for (let l = 1; l < h; l++) {
    let g = 0;
    for (let i = l; i < n; i++) g += (u[i] - ic) * (u[i - l] - ic);
    v0 += 2 * (1 - l / h) * (g / n);
  }
  return { ic, t: ic / Math.sqrt(Math.max(1e-12, v0) / n), n };
}

interface FactorSet {
  names: { id: string; name: string; note: string }[];
  f: number[][]; // [faktor][t]
  fwdZ: number[]; // return forward ter-normalisasi volatilitas
  fwd: number[]; // return forward mentah
}
/** z-score bergulir yang mengabaikan NaN (butuh ≥80% data di jendela) */
function zNaN(x: number[], w: number): number[] {
  return x.map((v, t) => {
    if (t < w - 1 || !Number.isFinite(v)) return NaN;
    const win = x.slice(t - w + 1, t + 1).filter((q) => Number.isFinite(q));
    if (win.length < 0.8 * w) return NaN;
    const m = mean(win);
    const sd = std(win);
    return sd > 0 ? (v - m) / sd : NaN;
  });
}
function oiFactor(a: AssetData, oi: OiLong | null): number[] | null {
  if (!oi) return null;
  const m = new Map(oi.t.map((t, i) => [t, oi.oiUsd[i]]));
  const lvl = a.ser.t.map((t) => m.get(Math.floor(t / 86_400_000) * 86_400_000) ?? NaN);
  const d7 = lvl.map((v, i) => (i >= 7 && Number.isFinite(v) && Number.isFinite(lvl[i - 7]) && v > 0 && lvl[i - 7] > 0 ? Math.log(v / lvl[i - 7]) : NaN));
  const z = zNaN(d7, 90).map((v) => (Number.isFinite(v) ? Math.max(-3, Math.min(3, v)) : NaN));
  return z.filter((v) => Number.isFinite(v)).length >= 400 ? z : null;
}
function buildFactors(a: AssetData, btc: AssetData | null, oiZ: number[] | null): FactorSet {
  const T = a.lr.length;
  const clip = (x: number) => (Number.isFinite(x) ? Math.max(-3, Math.min(3, x)) : NaN);
  const cum = [0];
  for (let i = 1; i < T; i++) cum.push(cum[i - 1] + a.lr[i]);
  const sum = (t: number, n: number) => (t - n >= 0 ? cum[t] - cum[t - n] : NaN);
  const mom = a.lr.map((_, t) => clip(sum(t, 60) / (a.vol[t] * Math.sqrt(60))));
  const mom20 = a.lr.map((_, t) => clip(sum(t, 20) / (a.vol[t] * Math.sqrt(20))));
  const rev = a.lr.map((_, t) => clip(-sum(t, 3) / (a.vol[t] * Math.sqrt(3))));
  const fundZ = rollingZ(rollingMean(a.fund, 7).map((v) => (Number.isFinite(v) ? v : 0)), 90).map(clip);
  const imb = a.ser.tqv ? a.ser.tqv.map((v, i) => (a.ser.qv[i] > 0 ? (2 * v - a.ser.qv[i]) / a.ser.qv[i] : 0)) : new Array(T).fill(0);
  const cvdZ = rollingZ(rollingMean(imb, 10).map((v) => (Number.isFinite(v) ? v : 0)), 90).map(clip);
  let rs = new Array(T).fill(0);
  if (btc && btc.coin !== a.coin) {
    const bm = new Map(btc.ser.t.map((t, i) => [t, i]));
    const diff = a.ser.t.map((t, i) => {
      const j = bm.get(t);
      return j !== undefined && i > 0 ? a.lr[i] - btc.lr[j] : 0;
    });
    const dc = [0];
    for (let i = 1; i < T; i++) dc.push(dc[i - 1] + diff[i]);
    const dsd = rollingMean(diff.map((x) => x * x), 60).map(Math.sqrt);
    rs = diff.map((_, t) => (t >= 30 ? clip((dc[t] - dc[t - 30]) / (dsd[t] * Math.sqrt(30))) : NaN));
  }
  // tren Kalman (parameter tetap, causal): kemiringan ÷ galat baku; kolinearitas dengan momentum ditangani penalti korelasi + bobot IC
  const kal = kalmanTrend(cum, a.vol).z.map(clip);
  const fwd = a.lr.map((_, t) => (t + H < T ? cum[t + H] - cum[t] : NaN));
  const fwdZ = fwd.map((v, t) => v / (a.vol[t] * Math.sqrt(H)));
  return {
    names: [
      { id: "mom", name: "Momentum 60h (vol-adj)", note: "Σ log-return 60 hari ÷ (σ·√60)" },
      { id: "mom20", name: "Momentum 20h (vol-adj)", note: "Σ log-return 20 hari ÷ (σ·√20); dikoreksi korelasi dengan momentum 60h" },
      { id: "rev", name: "Reversal 3h", note: "−Σ log-return 3 hari ÷ (σ·√3)" },
      { id: "fund", name: "Funding z-score (7h vs 90h)", note: "Posisi crowded; arah ditentukan data (IC)" },
      { id: "cvd", name: "Taker flow / CVD z-score", note: "Imbalance taker 10 hari vs 90 hari" },
      { id: "kal", name: "Tren Kalman (kemiringan ÷ galat)", note: "Filter Kalman tren lokal pada log-harga; parameter tetap sehingga tidak ada kebocoran. Dikoreksi redundansi terhadap momentum" },
      { id: "rs", name: "Kekuatan relatif vs BTC (30h)", note: "Return relatif ÷ vol relatif; 0 untuk BTC" },
      ...(oiZ ? [{ id: "oi", name: "Perubahan open interest 7h (z 90h)", note: "Δln(OI USD) 7 hari, Bybit berhistori panjang; arah ditentukan data (IC)" }] : []),
    ],
    f: [mom, mom20, rev, fundZ, cvdZ, kal, rs, ...(oiZ ? [oiZ] : [])],
    fwdZ,
    fwd,
  };
}

/** bobot faktor pada waktu t: IC bergulir 730 hari (bobot naik halus dari |t|=1 ke 2,5) yang hasil forward-nya SUDAH diketahui (s+H ≤ t), penalti korelasi. */
function weightsAt(F: FactorSet, t: number): { w: number[]; ic: (number | null)[]; icT: (number | null)[] } {
  const end = t - H;
  const start = Math.max(0, end - 730);
  const k = F.f.length;
  const ics: (number | null)[] = [];
  const ts: (number | null)[] = [];
  const raw: number[] = [];
  for (let i = 0; i < k; i++) {
    const x = F.f[i].slice(start, end + 1);
    const y = F.fwdZ.slice(start, end + 1);
    const st = icStat(x, y, H);
    if (st.n < 150 || !Number.isFinite(st.ic)) {
      ics.push(null);
      ts.push(null);
      raw.push(0);
      continue;
    }
    ics.push(st.ic);
    ts.push(st.t);
    raw.push(st.ic * (st.n / (st.n + 200)) * Math.min(1, Math.max(0, (Math.abs(st.t) - 1) / 1.5)));
  }
  const w = raw.map((r, i) => {
    if (r === 0) return 0;
    let pen = 0;
    for (let j = 0; j < k; j++) {
      if (j === i || raw[j] === 0) continue;
      const a = F.f[i].slice(start, end + 1);
      const b = F.f[j].slice(start, end + 1);
      const m = Math.min(a.length, b.length);
      const c = corr(a.slice(0, m).map((v) => (Number.isFinite(v) ? v : 0)), b.slice(0, m).map((v) => (Number.isFinite(v) ? v : 0)));
      pen += Number.isFinite(c) ? Math.abs(c) : 0;
    }
    return r / (1 + pen);
  });
  return { w, ic: ics, icT: ts };
}

function compositeAt(F: FactorSet, t: number, w: number[]): number {
  let num = 0;
  let den = 0;
  for (let i = 0; i < w.length; i++) {
    const v = F.f[i][t];
    if (w[i] === 0 || !Number.isFinite(v)) continue;
    num += w[i] * v;
    den += Math.abs(w[i]);
  }
  // penyusutan halus: bila total bobot (kekuatan bukti) kecil, skor otomatis mendekati 0
  return den > 0 ? num / (den + 0.05) : 0;
}

const TH = 0.25;
async function compute(coin: string): Promise<QuantDecision> {
  const [ser, btcSer] = await Promise.all([futuresHistory(coin, "1d"), coin === "BTC" ? null : futuresHistory("BTC", "1d").catch(() => null)]);
  const [fa, fb] = await Promise.all([fundingHistory(ser.prov.symbol).catch(() => null), btcSer ? fundingHistory(btcSer.prov.symbol).catch(() => null) : null]);
  const a = prepAsset(coin, ser, fa ? fa.points : null);
  const btc = btcSer ? prepAsset("BTC", btcSer, fb ? fb.points : null) : null;
  const T = a.lr.length;
  const warnings: string[] = [];
  const closeByDay = new Map(ser.t.map((t, i) => [Math.floor(t / 86_400_000) * 86_400_000, ser.c[i]]));
  const [oiRes, probe] = await Promise.all([openInterestLong(coin, closeByDay).catch((e) => ({ series: null, reason: String((e as Error).message).slice(0, 80) })), onchainProbe(coin).catch(() => ({ ok: false, flows: false, days: 0, reason: "probe gagal" }))]);
  const oiZ = oiFactor(a, oiRes.series);
  if (T < 500) warnings.push(`Histori hanya ${T} hari: kalibrasi statistik terbatas.`);
  if (!fa) warnings.push("Funding historis tidak tersedia: faktor funding dinonaktifkan.");
  const F = buildFactors(a, btc, oiZ);

  // seri komposit causal (bobot dihitung ulang tiap 5 hari)
  const comp = new Array(T).fill(NaN);
  let wNow = new Array(F.f.length).fill(0);
  const start = 365 + 150 + H;
  for (let t = start; t < T; t++) {
    if ((t - start) % 5 === 0) wNow = weightsAt(F, t).w;
    comp[t] = compositeAt(F, t, wNow);
  }
  const last = T - 1;
  const cur = weightsAt(F, last);
  const compNow = comp[last];

  // kalibrasi: sinyal historis yang hasilnya sudah diketahui
  const hist: { c: number; o: number; t: number }[] = [];
  for (let t = start; t + H < T; t++) {
    const c = comp[t];
    if (!Number.isFinite(c) || Math.abs(c) < TH || !Number.isFinite(F.fwd[t])) continue;
    hist.push({ c: Math.abs(c), o: Math.sign(c) * (Math.exp(F.fwd[t]) - 1) - COST_RT, t });
  }
  const mags = hist.map((h) => h.c).sort((x, y) => x - y);
  const q1 = mags[Math.floor(mags.length / 3)] ?? TH;
  const q2 = mags[Math.floor((2 * mags.length) / 3)] ?? TH;
  const bins = [
    { name: `Lemah (|skor| ${TH.toFixed(2)}–${q1.toFixed(2)})`, lo: TH, hi: q1 },
    { name: `Sedang (${q1.toFixed(2)}–${q2.toFixed(2)})`, lo: q1, hi: q2 },
    { name: `Kuat (≥ ${q2.toFixed(2)})`, lo: q2, hi: Infinity },
  ];
  const table: Calib[] = bins.map((b) => {
    const xs = hist.filter((h) => h.c >= b.lo && h.c < b.hi).map((h) => h.o);
    const n = xs.length;
    const nEff = Math.max(1, n / H);
    const wins = xs.filter((v) => v > 0).length;
    const raw = n ? wins / n : 0.5;
    const lam = nEff / (nEff + 120);
    const shr = 0.5 + lam * (raw - 0.5);
    const w = wilson(Math.round(shr * nEff), nEff);
    const ws = xs.filter((v) => v > 0);
    const ls = xs.filter((v) => v <= 0);
    const rawE = n ? mean(xs) : 0;
    return {
      bucket: b.name,
      n,
      nEff: Number(nEff.toFixed(1)),
      winRate: shr,
      rawWinRate: raw,
      rawExpectancy: rawE,
      ciLow: w.lo,
      ciHigh: w.hi,
      expectancy: lam * rawE,
      expectancySe: n > 1 ? std(xs) / Math.sqrt(nEff) : 0,
      avgWin: ws.length ? mean(ws) : 0,
      avgLoss: ls.length ? -mean(ls) : 0,
      pEdge: n > 1 ? posteriorEdge(rawE, std(xs) / Math.sqrt(nEff), 0.01).pPositive : undefined,
    };
  });
  const absNow = Math.abs(compNow);
  const curCal = absNow >= TH ? table[absNow >= q2 ? 2 : absNow >= q1 ? 1 : 0] : null;

  const regime = analyzeVol(ser);
  const price = ser.c[ser.c.length - 1];
  const factors: FactorView[] = F.names.map((nm, i) => ({ id: nm.id, name: nm.name, z: F.f[i][last], ic: cur.ic[i], icT: cur.icT[i], weight: cur.w[i], note: nm.note }));

  // keputusan
  const whyWait: string[] = [];
  let decision: QuantDecision["decision"] = "WAIT";
  if (!Number.isFinite(compNow) || absNow < TH) whyWait.push(`Skor komposit ${Number.isFinite(compNow) ? compNow.toFixed(2) : "–"} di bawah ambang ±${TH}: tidak ada sinyal.`);
  else if (!curCal || curCal.nEff < 15) whyWait.push(`Sampel historis untuk sinyal serupa terlalu sedikit (n_eff ${curCal?.nEff ?? 0} < 15): probabilitas tidak dapat dikalibrasi.`);
  else if (!(curCal.expectancy > 0)) whyWait.push(`Expectancy historis setelah biaya ${(curCal.expectancy * 100).toFixed(2)}% ≤ 0: sinyal serupa tidak menghasilkan keuntungan.`);
  else if (!(curCal.winRate > 0.5)) whyWait.push(`Win-rate historis ${(curCal.winRate * 100).toFixed(0)}% tidak melebihi 50%.`);
  else if (curCal.expectancy / Math.max(1e-9, curCal.expectancySe) < 1) whyWait.push(`Expectancy ${(curCal.expectancy * 100).toFixed(2)}% belum melebihi 1 galat baku (t<1): tidak dapat dibedakan dari nol.`);
  else if (regime.regime === "ekstrem") whyWait.push("Rezim volatilitas ekstrem: sinyal ditahan.");
  else decision = compNow > 0 ? "LONG" : "SHORT";
  // validasi probabilitas: bin dibentuk dari 60% awal (dengan jeda H sinyal agar hasil tidak tumpang tindih), diuji pada 40% akhir
  let validation: QuantDecision["validation"] = null;
  {
    const cut = Math.floor(hist.length * 0.6);
    const tr = hist.slice(0, Math.max(0, cut - H)), te = hist.slice(cut);
    if (tr.length >= 90 && te.length >= 60) {
      const mg = tr.map((h) => h.c).sort((x, y) => x - y);
      const e1 = mg[Math.floor(mg.length / 3)], e2 = mg[Math.floor((2 * mg.length) / 3)];
      const bin = (c: number) => (c >= e2 ? 2 : c >= e1 ? 1 : 0);
      const wr = [0, 1, 2].map((b) => {
        const xs = tr.filter((h) => bin(h.c) === b);
        const nE = Math.max(1, xs.length / H), raw = xs.length ? xs.filter((h) => h.o > 0).length / xs.length : 0.5, lam = nE / (nE + 120);
        return 0.5 + lam * (raw - 0.5);
      });
      const base = tr.filter((h) => h.o > 0).length / tr.length;
      const p = te.map((h) => wr[bin(h.c)]), y = te.map((h) => (h.o > 0 ? 1 : 0));
      const bs = brierSkill(p, y, base);
      validation = { nTrain: tr.length, nTest: te.length, brier: bs.brier, brierBase: bs.brierBase, skill: bs.skill, ece: ece(p, y) };
    }
  }
  const strong0 = decision !== "WAIT" && !!curCal && curCal.ciLow > 0.5 && curCal.expectancy / Math.max(1e-9, curCal.expectancySe) >= 2;
  // label "signifikan" juga mensyaratkan probabilitas terkalibrasi lebih baik dari tebakan dasar di data uji kronologis
  const strong = strong0 && !(validation && validation.skill <= 0);
  const evidenceLevel: QuantDecision["evidenceLevel"] = decision === "WAIT" ? "tidak-ada" : strong ? "signifikan" : "indikatif";
  if (strong0 && !strong) warnings.push("Probabilitas belum lebih baik dari tebakan dasar pada data uji kronologis (Brier skill ≤ 0): label 'signifikan' ditahan menjadi 'indikatif'.");
  const sgn = decision === "LONG" ? 1 : -1;

  // level & ukuran posisi
  const atr = (() => {
    const tr = ser.c.map((_, i) => (i ? Math.max(ser.h[i] - ser.l[i], Math.abs(ser.h[i] - ser.c[i - 1]), Math.abs(ser.l[i] - ser.c[i - 1])) : ser.h[i] - ser.l[i]));
    return mean(tr.slice(-14));
  })();
  const hmmFit: HmmFit | null = fitHmm2(a.lr.slice(1));
  const hmm: QuantDecision["hmm"] = hmmFit ? { supported: hmmFit.supported, pStressNow: hmmFit.pStressNow, calmSigmaAnnPct: hmmFit.calm.sigma * Math.sqrt(PPY) * 100, stressSigmaAnnPct: hmmFit.stress.sigma * Math.sqrt(PPY) * 100, stressExpectedDays: hmmFit.stress.expectedDays, calmShare: hmmFit.calm.share } : null;
  let levels: QuantDecision["levels"] = null;
  let sizing: QuantDecision["sizing"] = null;
  if (decision !== "WAIT" && curCal) {
    const risk = 1.5 * atr;
    const mult = [1.5, 2.5, 4];
    levels = { entry: price, sl: price - sgn * risk, tp: mult.map((m) => price + sgn * risk * m), rr: mult, slPct: (risk / price) * 100 };
    const pLow = curCal.ciLow;
    const b = curCal.avgLoss > 0 ? curCal.avgWin / curCal.avgLoss : 0;
    const kelly = b > 0 ? Math.max(0, pLow - (1 - pLow) / b) : 0;
    const used = 0.25 * kelly;
    // signifikan: ¼-Kelly dari batas bawah CI (maks 1%); indikatif: uji kecil 0,25% ekuitas
    const riskPct = evidenceLevel === "signifikan" ? Math.min(1, Math.max(0.25, used * 100)) : 0.25;
    const volCap = (0.2 / regime.forecast.d5) * 100;
    const stress = hmm?.supported ? stressScale(hmm.pStressNow) : 1;
    const posPct = Math.min(riskPct / levels.slPct * 100, volCap) * stress;
    sizing = { riskPctEquity: riskPct, positionPctEquity: posPct, kellyFull: kelly, kellyUsed: used, volCapPct: volCap, stressScale: stress, note: (stress < 1 ? `Dikurangi ×${stress.toFixed(2)} karena HMM menilai peluang rezim bergejolak ${(hmm!.pStressNow * 100).toFixed(0)}%. ` : "") + (evidenceLevel === "signifikan" ? "Risiko = ¼-Kelly dari batas bawah CI95 win-rate (1% ekuitas maks). Ukuran posisi = risiko ÷ jarak SL, dibatasi target volatilitas 20%/tahun." : "Bukti INDIKATIF (belum signifikan): risiko dibatasi 0,25% ekuitas sebagai uji kecil. Ukuran posisi = risiko ÷ jarak SL, dibatasi target volatilitas 20%/tahun.") };
  }

  // redundansi: korelasi antar faktor aktif (jendela 730 hari) → jumlah faktor independen efektif
  let redundancy: QuantDecision["redundancy"] = null;
  {
    const act = cur.w.map((w, i) => (w !== 0 ? i : -1)).filter((i) => i >= 0);
    if (act.length >= 2) {
      const lo = Math.max(0, T - 730);
      const cols = act.map((i) => F.f[i].slice(lo).map((v) => (Number.isFinite(v) ? v : 0)));
      const C = cols.map((x) => cols.map((y) => { const c = corr(x, y); return Number.isFinite(c) ? c : 0; }));
      redundancy = { active: act.length, effective: effectiveFactors(C) };
    } else if (act.length === 1) redundancy = { active: 1, effective: 1 };
  }

  // bukti
  const bull: string[] = [];
  const bear: string[] = [];
  const contra: string[] = [];
  for (const f of factors) {
    if (!Number.isFinite(f.z) || f.weight === 0) continue;
    const signed = Math.sign(f.weight) * f.z;
    const line = `${f.name}: z=${f.z.toFixed(2)}, IC=${f.ic?.toFixed(3)} (t=${f.icT?.toFixed(1)}), bobot ${f.weight.toFixed(3)}`;
    if (signed > 0.5) bull.push(line);
    else if (signed < -0.5) bear.push(line);
  }
  if (regime.regime === "tinggi" || regime.regime === "ekstrem") bear.push(`Volatilitas ${regime.regime} (persentil ${(regime.percentile * 100).toFixed(0)}%): risiko gap dan stop terlewati.`);
  if (regime.trend.label === "trending") bull.push(`Rezim trending (VR5 z=${regime.trend.vr5z.toFixed(1)}, efisiensi ${regime.trend.efficiency.toFixed(2)}).`);
  if (regime.trend.label === "mean-reverting") bear.push(`Rezim mean-reverting (VR5 z=${regime.trend.vr5z.toFixed(1)}): momentum kurang andal.`);
  if (compNow > 0 && bear.length) contra.push(`Skor condong LONG tetapi ${bear.length} bukti berlawanan (lihat bearish).`);
  if (compNow < 0 && bull.length) contra.push(`Skor condong SHORT tetapi ${bull.length} bukti berlawanan (lihat bullish).`);

  let technical: QuantDecision["technical"] = null;
  try {
    const ta = await analyzeCoin(coin);
    technical = { decision: ta.decision, confidence: ta.confidence, validity: ta.validity };
    if (decision !== "WAIT" && ta.decision !== "WAIT" && ta.decision !== decision) contra.push(`Analisis teknikal intraday (15m–1d) menyatakan ${ta.decision}, berlawanan dengan keputusan kuantitatif ${decision}.`);
  } catch {
    /* intraday tidak tersedia */
  }

  const confidence = decision === "WAIT" || !curCal ? null : Math.round(Math.min(100, Math.max(0, curCal.ciLow * 100)));
  if (decision !== "WAIT" && evidenceLevel === "indikatif") warnings.push("Bukti INDIKATIF: edge historis positif tetapi belum signifikan secara statistik. Pakai ukuran kecil.");
  return {
    coin,
    at: Date.now(),
    horizonDays: H,
    decision,
    evidenceLevel,
    composite: Number.isFinite(compNow) ? compNow : 0,
    confidence,
    calibrated: curCal,
    calibrationTable: table,
    price,
    levels,
    sizing,
    hmm,
    tail: (() => { const e5 = expectedShortfall(a.lr.slice(1), 0.05), e1 = expectedShortfall(a.lr.slice(1), 0.01); return e5 !== null && e1 !== null ? { es5: e5, es1: e1 } : null; })(),
    validation,
    redundancy,
    factors,
    regime,
    evidence: { bullish: bull, bearish: bear, contradictions: contra, whyWait },
    technical,
    sampleBars: T,
    firstDate: ser.t[0],
    provenance: [ser.prov, ...(fa ? [fa.prov] : [])],
    dataStatus: [
      { item: "Candle & taker flow harian", status: "delayed", note: "Bar harian terakhir yang sudah tutup (UTC); tertinggal hingga 24 jam" },
      { item: "Funding rate historis", status: fa ? "delayed" : "unavailable", note: fa ? "Riwayat lengkap sejak kontrak; pembayaran terbaru ≤ 8 jam" : "Gagal dimuat" },
      oiRes.series
        ? { item: "Open interest historis", status: oiZ ? ("delayed" as const) : ("terbatas" as const), note: oiZ ? `${oiRes.series.source}: ${oiRes.series.days} hari sejak ${new Date(oiRes.series.first).toISOString().slice(0, 10)}; dipakai sebagai faktor "OI 7h"` : `${oiRes.series.source}: ${oiRes.series.days} hari — kurang dari 400 hari berpasangan, tidak dipakai sebagai faktor` }
        : { item: "Open interest historis", status: "unavailable" as const, note: `Bybit gagal (${oiRes.reason}); Binance hanya ±30 hari sehingga tidak dipakai` },
      { item: "Histori whale / wallet", status: "unavailable" as const, note: "Tidak ada sumber gratis yang menyimpan histori whale/wallet. Tidak dikarang dan tidak dipakai sebagai faktor" },
      probe.flows
        ? { item: "Netflow bursa & on-chain", status: "delayed" as const, note: `Coin Metrics Community (harian, ${probe.days}+ hari); lihat tab Event Study. Tertinggal 1–2 hari sehingga belum menjadi faktor skor` }
        : { item: "Netflow bursa & on-chain", status: "unavailable" as const, note: probe.reason || "Tidak tersedia untuk aset ini" },
      { item: "Harga saat ini", status: "real-time", note: "Entry memakai close harian terakhir; cek harga live sebelum eksekusi" },
    ],
    warnings,
    disclaimer: "Probabilitas dikalibrasi dari hasil historis sinyal serupa (overlap diperhitungkan lewat n_eff = n/h). Perilaku pasar dapat berubah; bukan jaminan dan bukan nasihat keuangan.",
  };
}

export async function quantDecision(coinIn: string): Promise<QuantDecision> {
  const coin = coinIn.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/USDT$/, "");
  if (!coin) throw new Error("Koin tidak valid");
  const r = await cached(`qd2:${coin}`, 15 * 60_000, () => compute(coin));
  return { ...r.value, at: r.at, stale: r.stale };
}

export interface DecisionRow {
  coin: string;
  decision: "LONG" | "SHORT" | "WAIT";
  composite: number;
  confidence: number | null;
  winRateLow: number | null;
  expectancyPct: number | null;
  regime: string;
  /** tingkat bukti statistik: signifikan, indikatif (positif tapi belum signifikan), atau tidak-ada */
  evidence: QuantDecision["evidenceLevel"];
  note: string;
}
/** Pindai banyak pair teratas menurut volume. Dibatasi agar aman dari rate limit API gratis. */
export async function quantScan(limit = 20): Promise<{ at: number; rows: DecisionRow[]; scanned: number; failed: string[] }> {
  const r = await cached(`qscan2:${limit}`, 20 * 60_000, async () => {
    const uni = (await currentUniverse()).slice(0, limit);
    const res = await pool(uni, 3, (u) => quantDecision(u.coin));
    const rows: DecisionRow[] = [];
    const failed: string[] = [];
    res.forEach((x, i) => {
      if (x.status === "fulfilled") {
        const d = x.value;
        rows.push({ coin: d.coin, decision: d.decision, composite: d.composite, confidence: d.confidence, winRateLow: d.calibrated?.ciLow ?? null, expectancyPct: d.calibrated ? d.calibrated.expectancy * 100 : null, regime: d.regime.regime, evidence: d.evidenceLevel, note: d.evidence.whyWait[0] ?? d.evidence.contradictions[0] ?? "" });
      } else failed.push(uni[i].coin);
    });
    rows.sort((a, b) => (b.confidence ?? -1) - (a.confidence ?? -1) || Math.abs(b.composite) - Math.abs(a.composite));
    return { rows, scanned: uni.length, failed };
  });
  return { at: r.at, ...r.value };
}
export { evaluate, ewmaVol, logReturns, PPY };
