import { pbo as computePbo, type PboResult } from "./pbo";
import { cached } from "../cache";
import { frozen } from "../frozen";
import { deflatedSharpe, equityCurve, evaluate, monteCarlo, purgedKFold, walkForward, tradesFromPos, type Candidate, type McResult, type Metrics, type WfoFold } from "./backtest";
import { currentUniverse, fundingHistory, futuresHistory, pool, spotHistory, type Provenance } from "./data";
import { logReturns, mean, quantile, sortedCopy, std } from "./math";
import {
  CARRY, CARRY_GRID, CVD, CVD_GRID, PAIRS, PAIRS_GRID, PPY, ROTATION, ROTATION_GRID, TSMOM, TSMOM_GRID, XSMOM, XSMOM_GRID,
  buildCarry, buildCvd, buildPairs, buildPanel, buildTsmom, buildXsmom, prepAsset,
  type AssetData, type BuildOut, type Params, type StrategySpec,
} from "./strategies";
import type { Costs } from "./backtest";

export const CODE_VERSION = "aqta-quant-1.1";
export type StrategyId = "tsmom" | "xsmom" | "rotation" | "pairs" | "carry" | "cvd";

export interface ReportRequest {
  strategy: StrategyId;
  coin: string;
  coinB?: string;
  feeBps: number;
  slipBps: number;
}
export interface Row {
  id: string;
  params: Params;
  sharpe: number;
  cagr: number;
  mdd: number;
  trades: number;
}
export interface AblationRow {
  name: string;
  sharpe: number;
  cagr: number;
  mdd: number;
  dSharpe: number;
}
export interface RegimeRow {
  regime: string;
  bars: number;
  sharpe: number;
  meanBarPct: number;
}
export interface QuantReport {
  version: string;
  at: number;
  stale?: boolean;
  spec: Pick<StrategySpec, "id" | "name" | "family" | "formula" | "rules" | "stop" | "assumptions">;
  request: ReportRequest;
  costs: Costs & { note: string };
  data: Provenance[];
  span: { from: number; to: number; bars: number };
  oos: Metrics | null;
  buyHold: Metrics | null;
  inSampleBest: Row | null;
  wfo: { folds: WfoFold[]; stability: number; modal: string | null; note: string };
  cv: { k: number; purge: number; embargo: number; foldSharpes: number[]; meanSharpe: number; stability: number };
  mc: McResult | null;
  dsr: { dsr: number | null; sr0: number; trials: number; note: string };
  /** Probability of Backtest Overfitting (CSCV) atas seluruh grid parameter; null bila grid < 4 kandidat atau histori terlalu pendek */
  pbo?: PboResult | null;
  sensitivity: { rows: Row[]; fractionPositive: number; fractionNearBest: number };
  ablation: AblationRow[];
  regimes: RegimeRow[];
  equity: { t: number[]; strat: number[]; bench: number[] };
  /** return harian OOS penuh (setelah biaya) untuk penggabungan portofolio; tidak ditampilkan di UI */
  oosSeries?: { t: number[]; r: number[] };
  current: Record<string, unknown>;
  verdict: { level: "bukti-kuat" | "bukti-lemah" | "tidak-ada-bukti" | "tidak-valid"; reasons: string[] };
  warnings: string[];
  audit: { seed: number; grid: number; ppy: number; execution: string };
}

const EXEC = "Keputusan di close bar t, eksekusi di open bar t+1 (+biaya & slippage). Tanpa data masa depan; semua rolling statistik causal.";
const downsample = <T>(a: T[], n = 220) => (a.length <= n ? a : a.filter((_, i) => i % Math.ceil(a.length / n) === 0 || i === a.length - 1));
/** ID kandidat = semua parameter yang BERVARIASI di grid (unik per kombinasi) */
const idOf = (p: Params, varying: string[]) => varying.map((k) => `${k}${p[k]}`).join("_");
const varyingKeys = (grid: Params[]) => Object.keys(grid[0]).filter((k) => new Set(grid.map((g) => String(g[k]))).size > 1);

function regimeLabels(vol: number[]): number[] {
  const sorted: number[] = [];
  return vol.map((v) => {
    if (!Number.isFinite(v)) return -1;
    let lab = -1;
    if (sorted.length >= 120) {
      let lo = 0;
      let hi = sorted.length;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (sorted[m] < v) lo = m + 1;
        else hi = m;
      }
      const p = lo / sorted.length;
      lab = p < 1 / 3 ? 0 : p < 2 / 3 ? 1 : 2;
    }
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (sorted[m] < v) lo = m + 1;
      else hi = m;
    }
    sorted.splice(lo, 0, v);
    return lab;
  });
}

interface Ctx {
  spec: StrategySpec;
  grid: Params[];
  build: (p: Params) => BuildOut;
  times: number[];
  bench: number[];
  vol: number[];
  ablations: { name: string; o: Params }[];
  prov: Provenance[];
  warnings: string[];
  current: (out: BuildOut) => Record<string, unknown>;
  req: ReportRequest;
  extraTrials?: number;
}

function assemble(x: Ctx, cost: Costs): QuantReport {
  const outs = x.grid.map((p) => x.build(p));
  const vk = varyingKeys(x.grid);
  const cands: Candidate[] = outs.map((o, i) => ({ id: idOf(x.grid[i], vk), params: x.grid[i], r: o.res.r, pos: o.pos }));
  if (new Set(cands.map((c) => c.id)).size !== cands.length) throw new Error("ID kandidat tidak unik");
  const T = cands[0].r.length;
  const minTrain = Math.min(365, Math.floor(T * 0.4));
  const test = T > 900 ? 90 : 60;
  const lookback = x.spec.maxLookback(x.grid);
  const purge = Math.min(lookback, Math.floor(minTrain / 2));
  const warnings = [...x.warnings];
  const base: Omit<QuantReport, "oos" | "buyHold" | "wfo" | "cv" | "mc" | "dsr" | "sensitivity" | "ablation" | "regimes" | "equity" | "current" | "verdict" | "inSampleBest"> = {
    version: CODE_VERSION,
    at: Date.now(),
    spec: { id: x.spec.id, name: x.spec.name, family: x.spec.family, formula: x.spec.formula, rules: x.spec.rules, stop: x.spec.stop, assumptions: x.spec.assumptions },
    request: x.req,
    costs: { ...cost, note: "Biaya per sisi = fee + slippage (bps) × |perubahan bobot|; funding perpetual dihitung terpisah dari data nyata." },
    data: x.prov,
    span: { from: x.times[1] ?? 0, to: x.times[T - 1] ?? 0, bars: T },
    warnings,
    audit: { seed: 12345, grid: x.grid.length, ppy: PPY, execution: EXEC },
  };
  if (T < minTrain + purge + test) {
    return { ...base, oos: null, buyHold: null, inSampleBest: null, wfo: { folds: [], stability: 0, modal: null, note: "Histori terlalu pendek untuk walk-forward." }, cv: { k: 0, purge, embargo: 0, foldSharpes: [], meanSharpe: 0, stability: 0 }, mc: null, dsr: { dsr: null, sr0: 0, trials: cands.length, note: "Tidak dihitung" }, sensitivity: { rows: [], fractionPositive: 0, fractionNearBest: 0 }, ablation: [], regimes: [], equity: { t: [], strat: [], bench: [] }, current: {}, verdict: { level: "tidak-valid", reasons: [`Histori ${T} bar < minimum ${minTrain + purge + test} untuk validasi out-of-sample.`] } };
  }
  const wfo = walkForward(cands, T, { minTrain, test, purge, anchored: true });
  // trade OOS per fold (tanpa menggabungkan lintas fold)
  const byId = new Map(cands.map((c) => [c.id, c]));
  const oosTrades: number[] = [];
  for (const f of wfo.folds) {
    const c = byId.get(f.chosen)!;
    oosTrades.push(...tradesFromPos(c.pos!.slice(f.testStart, f.testEnd), c.r.slice(f.testStart, f.testEnd)));
  }
  const oosM = evaluate(wfo.oosR, PPY, oosTrades);
  // benchmark pada indeks OOS yang sama
  const benchR = [0, ...wfo.oosIdx.map((t) => x.bench[t] ?? 0)];
  const bhM = evaluate(benchR, PPY);
  const eqS = equityCurve(wfo.oosR);
  const eqB = equityCurve(benchR);
  const tt = [x.times[wfo.oosIdx[0]], ...wfo.oosIdx.map((t) => x.times[t])];
  // sensitivitas (full-sample, in-sample)
  const rows: Row[] = cands.map((c, i) => {
    const m = evaluate(c.r, PPY, outs[i].trades);
    return { id: c.id, params: c.params, sharpe: m.sharpe, cagr: m.cagr, mdd: m.maxDrawdown, trades: m.trades };
  });
  rows.sort((a, b) => b.sharpe - a.sharpe);
  const best = rows[0] ?? null;
  const fracPos = rows.filter((r) => r.sharpe > 0).length / rows.length;
  const fracNear = best && best.sharpe > 0 ? rows.filter((r) => r.sharpe >= 0.5 * best.sharpe).length / rows.length : 0;
  // DSR pada OOS: variansi SR antar percobaan dihitung pada jendela OOS yang sama
  const srOos = (r: number[]) => {
    const seg = wfo.oosIdx.map((t) => r[t]);
    const s = std(seg);
    return s > 0 ? mean(seg) / s : 0;
  };
  const trialSr = cands.map((c) => srOos(c.r));
  const nExtra = (x.extraTrials ?? 1) - 1;
  for (let i = 0; i < nExtra; i++) trialSr.push(mean(trialSr)); // percobaan tambahan (mis. pasangan lain) = tanpa informasi tambahan, menaikkan N
  const sr = std(wfo.oosR.slice(1)) > 0 ? mean(wfo.oosR.slice(1)) / std(wfo.oosR.slice(1)) : 0;
  const dsr = deflatedSharpe(sr, oosM.bars, oosM.skew, oosM.kurt, trialSr);
  const mc = oosM.bars >= 120 ? monteCarlo(wfo.oosR, PPY, 500, 12345) : null;
  const pboRes = (() => { try { return computePbo(cands.map((c) => c.r.slice(0, T)), 16); } catch { return null; } })();
  const cvRaw = purgedKFold(cands, T, 5, purge, Math.floor(purge / 2));
  const cvR = { ...cvRaw, meanSharpe: Number.isFinite(cvRaw.meanSharpe) ? cvRaw.meanSharpe : 0 };
  // ablation pada parameter modal
  const modal = wfo.modalId ? byId.get(wfo.modalId) : cands[0];
  const baseOut = modal ? outs[cands.indexOf(modal)] : outs[0];
  const baseM = evaluate(baseOut.res.r, PPY, baseOut.trades);
  const ablation: AblationRow[] = [{ name: "Baseline (parameter modal)", sharpe: baseM.sharpe, cagr: baseM.cagr, mdd: baseM.maxDrawdown, dSharpe: 0 }];
  for (const a of x.ablations) {
    try {
      const o = x.build({ ...(modal?.params ?? x.grid[0]), ...a.o });
      const m = evaluate(o.res.r, PPY, o.trades);
      ablation.push({ name: a.name, sharpe: m.sharpe, cagr: m.cagr, mdd: m.maxDrawdown, dSharpe: m.sharpe - baseM.sharpe });
    } catch {
      /* varian tak berlaku */
    }
  }
  // kinerja per rezim volatilitas pada OOS
  const lab = regimeLabels(x.vol);
  const names = ["Volatilitas rendah", "Volatilitas menengah", "Volatilitas tinggi"];
  const regimes: RegimeRow[] = [0, 1, 2].map((k) => {
    const seg = wfo.oosIdx.map((t, i) => ({ r: wfo.oosR[i + 1], l: lab[t] })).filter((v) => v.l === k).map((v) => v.r);
    const s = std(seg);
    return { regime: names[k], bars: seg.length, sharpe: s > 0 ? (mean(seg) / s) * Math.sqrt(PPY) : 0, meanBarPct: seg.length ? mean(seg) * 100 : 0 };
  });

  // vonis berbasis bukti
  const reasons: string[] = [];
  let level: QuantReport["verdict"]["level"] = "tidak-ada-bukti";
  const ciLow = oosM.sharpeCI[0];
  if (oosM.trades === 0) reasons.push("Tidak ada trade out-of-sample: sinyal/gate tidak pernah aktif pada data uji, sehingga tidak ada bukti apa pun.");
  else if (oosM.trades < 20) reasons.push(`Hanya ${oosM.trades} trade OOS: sampel kecil.`);
  if (dsr.dsr !== null) reasons.push(`DSR ${dsr.dsr.toFixed(2)} (${dsr.note}).`);
  reasons.push(`Sharpe OOS ${oosM.sharpe.toFixed(2)} (CI95 ${oosM.sharpeCI[0].toFixed(2)} … ${oosM.sharpeCI[1].toFixed(2)}); buy&hold ${bhM.sharpe.toFixed(2)}.`);
  reasons.push(`Stabilitas parameter antar fold ${(wfo.stability * 100).toFixed(0)}%; ${(fracPos * 100).toFixed(0)}% grid parameter punya Sharpe > 0.`);
  if (oosM.trades >= 20 && oosM.sharpe > 0.5 && ciLow > 0 && (dsr.dsr ?? 0) >= 0.9 && fracPos >= 0.6 && cvR.meanSharpe > 0) level = "bukti-kuat";
  else if (oosM.trades >= 10 && oosM.sharpe > 0 && (ciLow > -0.3 || (dsr.dsr ?? 0) >= 0.7) && fracPos >= 0.4 && cvR.meanSharpe > 0) level = "bukti-lemah";
  if (pboRes) {
    reasons.push(`PBO ${(pboRes.pbo * 100).toFixed(0)}% (${pboRes.candidates} kandidat, ${pboRes.combos} kombinasi CSCV): ${pboRes.note}`);
    if (pboRes.pbo > 0.5 && level === "bukti-kuat") { level = "bukti-lemah"; reasons.push("Level diturunkan: PBO > 50% berarti pemilihan parameter terbaik tidak bertahan di data uji."); }
  }
  if (oosM.sharpe <= 0) reasons.push("Sharpe OOS ≤ 0: tidak ada edge yang terukur pada data di luar sampel.");
  if (cvR.meanSharpe <= 0) reasons.push("Purged K-fold: rata-rata Sharpe fold ≤ 0.");
  if (T < 730) warnings.push(`Histori hanya ${T} bar (${(T / 365).toFixed(1)} tahun): kesimpulan statistik terbatas.`);

  const cur = baseOut ? x.current(baseOut) : {};
  return {
    ...base,
    oos: oosM,
    buyHold: bhM,
    inSampleBest: best,
    wfo: { folds: wfo.folds, stability: wfo.stability, modal: wfo.modalId, note: wfo.note },
    cv: { k: cvR.k, purge: cvR.purge, embargo: cvR.embargo, foldSharpes: cvR.foldSharpes, meanSharpe: cvR.meanSharpe, stability: cvR.stability },
    mc,
    dsr,
    pbo: pboRes,
    sensitivity: { rows, fractionPositive: fracPos, fractionNearBest: fracNear },
    ablation,
    regimes,
    equity: { t: downsample(tt), strat: downsample(eqS), bench: downsample(eqB) },
    oosSeries: { t: wfo.oosIdx.map((i) => x.times[i]), r: wfo.oosR.slice(1).map((v) => +v.toFixed(7)) },
    current: cur,
    verdict: { level, reasons },
    warnings,
  };
}

/* ---------------- loader data + pipeline per strategi ---------------- */
async function loadAsset(coin: string, withFunding = true): Promise<AssetData> {
  const ser = await futuresHistory(coin, "1d");
  const f = withFunding ? await fundingHistory(ser.prov.symbol) : null;
  return prepAsset(coin, ser, f ? f.points : null);
}
const bhRet = (a: AssetData) => a.ser.c.map((c, i) => (i ? c / a.ser.c[i - 1] - 1 : 0));

async function reportFor(req: ReportRequest): Promise<QuantReport> {
  const cost: Costs = { feeBps: req.feeBps, slipBps: req.slipBps };
  const coin = req.coin.toUpperCase();
  const warnings: string[] = [];
  if (req.strategy === "tsmom" || req.strategy === "cvd") {
    const a = await loadAsset(coin);
    const prov = [a.ser.prov];
    const spec = req.strategy === "tsmom" ? TSMOM : CVD;
    const grid = req.strategy === "tsmom" ? TSMOM_GRID : CVD_GRID;
    const build = (p: Params) => (req.strategy === "tsmom" ? buildTsmom(a, p, cost) : buildCvd(a, p, cost));
    const abl: { name: string; o: Params }[] = req.strategy === "tsmom"
      ? [{ name: "Tanpa vol-targeting", o: { vt: 0 } }, { name: "Tanpa stop loss", o: { stop: 0 } }, { name: "Tanpa filter rezim", o: { regime: false } }, { name: "Long-only", o: { longOnly: true } }, { name: "Biaya ×2", o: { costMult: 2 } }, { name: "Tanpa biaya", o: { costMult: 0 } }]
      : [{ name: "Tanpa stop loss", o: { stop: 0 } }, { name: "Biaya ×2", o: { costMult: 2 } }, { name: "Tanpa biaya", o: { costMult: 0 } }];
    warnings.push(`Futures ${a.ser.prov.symbol}: histori sejak ${new Date(a.ser.t[0]).toISOString().slice(0, 10)}.`);
    return assemble({ spec, grid, build, times: a.ser.t, bench: bhRet(a), vol: a.vol, ablations: abl, prov, warnings, req, current: (o) => ({ targetWeight: o.target[0][o.target[0].length - 1], lastClose: a.ser.c[a.ser.c.length - 1] }) }, cost);
  }
  if (req.strategy === "xsmom" || req.strategy === "rotation") {
    const uni = (await currentUniverse()).slice(0, 26);
    const coins = [...new Set(["BTC", ...uni.map((u) => u.coin)])].slice(0, 26);
    const loaded = await pool(coins, 4, (c) => loadAsset(c));
    const assets = loaded.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    if (assets.length < 10) throw new Error("Data universe terlalu sedikit (<10 aset berhasil dimuat)");
    const pn = buildPanel(assets);
    const btc = assets.find((a) => a.coin === "BTC") ?? assets[0];
    const idx = new Map(btc.ser.t.map((t, i) => [t, i]));
    const bench = pn.t.map((t) => { const i = idx.get(t); return i ? btc.ser.c[i] / btc.ser.c[i - 1] - 1 : 0; });
    const vol = pn.t.map((t) => { const i = idx.get(t); return i !== undefined ? btc.vol[i] : NaN; });
    const isRot = req.strategy === "rotation";
    const grid = isRot ? ROTATION_GRID : XSMOM_GRID;
    const spec = isRot ? ROTATION : XSMOM;
    warnings.push(`Universe ${assets.length} aset (volume terbesar SAAT INI). Survivorship bias: pair yang sudah delisting tidak ada di API.`);
    if (loaded.some((r) => r.status === "rejected")) warnings.push(`${loaded.filter((r) => r.status === "rejected").length} aset gagal dimuat dan dilewati.`);
    const abl: { name: string; o: Params }[] = isRot ? [{ name: "Biaya ×2", o: { costMult: 2 } }, { name: "Tanpa biaya", o: { costMult: 0 } }] : [{ name: "Tanpa vol-targeting", o: { vt: 0 } }, { name: "Rebalance 14 hari", o: { R: 14 } }, { name: "Kuantil 20%", o: { q: 0.2 } }, { name: "Biaya ×2", o: { costMult: 2 } }, { name: "Tanpa biaya", o: { costMult: 0 } }];
    return assemble({ spec, grid, build: (p) => buildXsmom(pn, p, cost), times: pn.t, bench, vol, ablations: abl, prov: assets.map((a) => a.ser.prov).slice(0, 30), warnings, req, current: (o) => {
      const last = o.target.map((row, i) => ({ coin: pn.coins[i], w: row[row.length - 1] })).filter((x) => Math.abs(x.w) > 1e-9).sort((a, b) => b.w - a.w);
      return { holdings: last };
    } }, cost);
  }
  if (req.strategy === "pairs") {
    const b = (req.coinB ?? "ETH").toUpperCase();
    if (b === coin) throw new Error("Pilih dua aset berbeda");
    const [y, x] = await Promise.all([loadAsset(coin), loadAsset(b)]);
    const T = Math.min(y.ser.t.length, x.ser.t.length);
    const oy = y.ser.t.length - T;
    const times = y.ser.t.slice(oy);
    const bench = bhRet(y).slice(oy);
    warnings.push(`Pair ${coin}/${b}: irisan histori ${T} bar. Pasangan dipilih pengguna; selection bias mungkin ada.`);
    const abl: { name: string; o: Params }[] = [{ name: "z-entry 3,0", o: { zin: 3 } }, { name: "Biaya ×2", o: { costMult: 2 } }, { name: "Tanpa biaya", o: { costMult: 0 } }];
    return assemble({ spec: PAIRS, grid: PAIRS_GRID, build: (p) => buildPairs(y, x, p, cost), times, bench, vol: y.vol.slice(oy), ablations: abl, prov: [y.ser.prov, x.ser.prov], warnings, req, current: (o) => ({ weights: { [coin]: o.target[0][T - 1], [b]: o.target[1][T - 1] } }) }, cost);
  }
  // carry
  const spot = await spotHistory(coin, "1d");
  const perpSer = await futuresHistory(coin, "1d");
  const f = await fundingHistory(perpSer.prov.symbol);
  const sp = prepAsset(coin, spot, null);
  const pp = prepAsset(coin, perpSer, f.points);
  const idxP = new Set(perpSer.t);
  const times = spot.t.filter((t) => idxP.has(t));
  const spIdx = new Map(spot.t.map((t, i) => [t, i]));
  const bench = times.map((t) => { const i = spIdx.get(t)!; return i ? spot.c[i] / spot.c[i - 1] - 1 : 0; });
  warnings.push("Backtest memakai perpetual vs spot. Basis futures berjangka (kuartalan) tersedia live di tab Carry, tetapi histori dated-futures tidak tersedia gratis sehingga tidak ikut di-backtest.");
  return assemble({ spec: CARRY, grid: CARRY_GRID, build: (p) => buildCarry({ spot: sp, perp: pp }, p, cost), times, bench, vol: sp.vol.filter((_, i) => idxP.has(spot.t[i])), ablations: [{ name: "Leverage perp 5×", o: { lev: 5 } }, { name: "Biaya ×2", o: { costMult: 2 } }, { name: "Tanpa biaya", o: { costMult: 0 } }], prov: [spot.prov, perpSer.prov, f.prov], warnings, req, current: (o) => ({ on: o.target[0][o.target[0].length - 1] > 0 }) }, cost);
}

export async function quantReport(req: ReportRequest): Promise<QuantReport> {
  const key = `qr:${req.strategy}:${req.coin}:${req.coinB ?? ""}:${req.feeBps}:${req.slipBps}`;
  // Backtest sejarah dihitung sekali lalu dibekukan 30 hari di Redis (semua pengguna berbagi); memori hanya melapis agar cepat.
  const r = await cached(key, 20 * 60_000, async () => { const f = await frozen(`aqta:qr:v3:${key}`, () => reportFor(req)); return { rep: f.value, at: f.at }; });
  return { ...r.value.rep, at: r.value.at, stale: r.stale };
}
export { logReturns, quantile, sortedCopy };
