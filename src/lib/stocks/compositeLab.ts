/**
 * Skor komposit multi-faktor dengan bobot walk-forward + konstruksi portofolio (murni, deterministik).
 * Bobot tiap faktor pada tanggal t HANYA dari IC yang return majunya sudah selesai sebelum t (tanpa look-ahead);
 * faktor tanpa bukti (|t| < 1 pada histori yang ada) diberi bobot nol. Bila semua bobot nol, strategi tidak aktif
 * dan dianggap memegang rata-rata universe (tanpa keunggulan), bukan dihitung seolah ada sinyal.
 */
import { FACTORS, factorValue, ranks, spearman, normCdf, type Panel } from "./factorLab";

export interface CompCfg { rebalance: number; horizon: number; quantile: number; costRoundTrip: number; targetVol: number; minHistory: number; minNames: number; oosFraction: number; minPastIc: number; minValue: number }
export const COMP_CFG: CompCfg = { rebalance: 21, horizon: 21, quantile: 0.2, costRoundTrip: 0.005, targetVol: 0.15, minHistory: 252, minNames: 30, oosFraction: 0.4, minPastIc: 6, minValue: 2e9 };
export type Wt = "equal" | "invvol" | "voltarget";
export interface Perf { n: number; cagr: number; vol: number; sharpe: number; maxDD: number; hit: number; excessAnn: number; turnover: number }
export interface Pick { prevRank: number | null; code: string; sector: string | null; score: number; contrib: { id: string; z: number; w: number }[]; ret1m: number | null; value60: number | null; vol60: number | null }
export interface PortfolioW { name: string; w: { code: string; w: number }[]; vol: number | null; avgCorr: number | null; topSector: { name: string; w: number } | null }
export interface CompResult {
  version: string; asOf: number; cfg: CompCfg; universe: { n: number; from: number; to: number };
  weightsNow: { id: string; name: string; w: number; pastIc: number; pastT: number }[];
  perf: Record<Wt | "bench", { full: Perf; oos: Perf }>;
  curve: { dates: number[]; equal: number[]; invvol: number[]; voltarget: number[]; bench: number[] };
  active: { n: number; of: number };
  oosStart: number;
  boot: { meanExcess: number; lo: number; hi: number; pPos: number; n: number };
  decay: { status: "HEALTHY" | "WATCH" | "DECAYING" | "INVALIDATED" | "DATA KURANG"; recent: number; prior: number; nRecent: number; reason: string };
  stress: { excessDoubleCost: number; excessNoCost: number };
  plain: { headline: string; points: string[] };
  psr: number | null; trialsTotal: number;
  verdict: { label: "belum terbukti" | "indikasi lemah" | "indikasi kuat" | "tidak ada keunggulan"; reasons: string[] };
  regime: { breadth200: number | null; ret63: number | null; label: "risk-on" | "netral" | "risk-off" | "data kurang" };
  picks: Pick[]; portfolios: PortfolioW[]; limits: string[];
}
const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const sdv = (a: number[]) => { if (a.length < 2) return NaN; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
function zs(v: number[]): number[] { const r = ranks(v); const m = mean(r), s = sdv(r) || 1; return r.map((x) => (x - m) / s); }
function perf(r: number[], bench: number[], ppy: number, turn: number[]): Perf {
  const eq = r.reduce<number[]>((a, x) => (a.push((a[a.length - 1] ?? 1) * (1 + x)), a), []);
  let pk = 1, dd = 0; for (const e of eq) { pk = Math.max(pk, e); dd = Math.max(dd, (pk - e) / pk); }
  const yrs = r.length / ppy, s = sdv(r);
  return { n: r.length, cagr: yrs > 0 && eq.length ? eq[eq.length - 1] ** (1 / yrs) - 1 : NaN, vol: s * Math.sqrt(ppy), sharpe: s > 0 ? (mean(r) / s) * Math.sqrt(ppy) : NaN, maxDD: dd, hit: r.length ? r.filter((x) => x > 0).length / r.length : NaN, excessAnn: (mean(r) - mean(bench)) * ppy, turnover: mean(turn) };
}
function rng(seed: number) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function projSimplex(v: number[]): number[] { const u = [...v].sort((a, b) => b - a); let c = 0, th = 0; for (let i = 0; i < u.length; i++) { c += u[i]; const t = (c - 1) / (i + 1); if (u[i] - t > 0) th = t; } return v.map((x) => Math.max(0, x - th)); }

function covMatrix(rets: number[][]): number[][] {
  const n = rets.length, T = rets[0].length, m = rets.map(mean);
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => { let s = 0; for (let t = 0; t < T; t++) s += (rets[i][t] - m[i]) * (rets[j][t] - m[j]); return s / (T - 1); }));
}
export function ercWeights(C: number[][]): number[] {
  const n = C.length; let w = new Array(n).fill(1 / n);
  for (let it = 0; it < 300; it++) {
    const mrc = C.map((row) => row.reduce((s, c, j) => s + c * w[j], 0));
    const rc = w.map((x, i) => x * mrc[i]); const tgt = rc.reduce((a, b) => a + b, 0) / n;
    w = w.map((x, i) => (rc[i] > 0 ? x * Math.pow(tgt / rc[i], 0.5) : x)); const s = w.reduce((a, b) => a + b, 0); w = w.map((x) => x / s);
  }
  return w;
}
export function minVarWeights(C: number[][]): number[] {
  const n = C.length; let w = new Array(n).fill(1 / n);
  const L = Math.max(...C.map((r, i) => r.reduce((s, c, j) => s + Math.abs(c), 0) || 1e-9));
  for (let it = 0; it < 800; it++) { const g = C.map((row) => row.reduce((s, c, j) => s + c * w[j], 0)); w = projSimplex(w.map((x, i) => x - (1 / (2 * L)) * 2 * g[i])); }
  return w;
}
const portVol = (C: number[][], w: number[]) => Math.sqrt(w.reduce((s, wi, i) => s + wi * C[i].reduce((q, c, j) => q + c * w[j], 0), 0)) * Math.sqrt(245);

export function runComposite(P: Panel, o: { trialsTotal?: number; asOf?: number; cfg?: Partial<CompCfg> } = {}): CompResult {
  const cfg = { ...COMP_CFG, ...o.cfg };
  const n = P.dates.length, K = P.codes.length, ppy = 245 / cfg.rebalance;
  const trialsTotal = Math.max(o.trialsTotal ?? FACTORS.length + 1, FACTORS.length + 1);
  // IC historis tiap faktor pada tiap tanggal rebalance (return maju selesai di i+horizon)
  const idxs: number[] = []; for (let i = cfg.minHistory; i + cfg.horizon < n; i += cfg.rebalance) idxs.push(i);
  const fwd = (k: number, i: number) => P.adj[k][i + cfg.horizon] / P.adj[k][i] - 1;
  const icAt: number[][] = FACTORS.map((F) => idxs.map((i) => {
    const f: number[] = [], r: number[] = [];
    for (let k = 0; k < K; k++) { const x = factorValue(F.id, P, k, i), y = fwd(k, i); if (Number.isFinite(x) && Number.isFinite(y)) { f.push(x); r.push(y); } }
    return f.length >= cfg.minNames ? spearman(f, r) : NaN;
  }));
  const weightsFor = (j: number) => FACTORS.map((F, fi) => {
    // hanya IC yang return majunya sudah selesai sebelum idxs[j]
    const past = icAt[fi].filter((x, p) => p < j && idxs[p] + cfg.horizon <= idxs[j] && Number.isFinite(x));
    if (past.length < cfg.minPastIc) return { m: 0, t: 0, w: 0 };
    const m = mean(past), s = sdv(past), t = s > 0 ? (m / s) * Math.sqrt(past.length) : 0;
    return { m, t, w: Math.abs(t) >= 1 ? m : 0 };
  });
  const val60 = (k: number, i: number) => { let t = 0, c = 0; for (let j = i - 59; j <= i; j++) { const v = P.vol[k][j] * P.c[k][j]; if (Number.isFinite(v)) { t += v; c++; } } return c > 40 ? t / c : 0; };
  const scoreAt = (i: number, wts: { w: number }[]) => {
    const ks: number[] = [], sc: number[] = [], zf: number[][] = FACTORS.map(() => []);
    const raw: number[][] = FACTORS.map(() => new Array(K).fill(NaN));
    FACTORS.forEach((F, fi) => { for (let k = 0; k < K; k++) raw[fi][k] = factorValue(F.id, P, k, i); });
    for (let k = 0; k < K; k++) if (val60(k, i) >= cfg.minValue && FACTORS.every((_, fi) => Number.isFinite(raw[fi][k]) || wts[fi].w === 0)) ks.push(k);
    const sumAbs = wts.reduce((s, x) => s + Math.abs(x.w), 0);
    if (!ks.length || sumAbs === 0) return null;
    const Z = FACTORS.map((_, fi) => (wts[fi].w === 0 ? ks.map(() => 0) : zs(ks.map((k) => raw[fi][k]))));
    ks.forEach((_, q) => { sc.push(FACTORS.reduce((s, _f, fi) => s + (wts[fi].w / sumAbs) * Z[fi][q], 0)); });
    FACTORS.forEach((_, fi) => ks.forEach((_k, q) => zf[fi].push(Z[fi][q])));
    return { ks, sc, zf, sumAbs };
  };
  const vol60 = (k: number, i: number) => { const r: number[] = []; for (let j = i - 59; j <= i; j++) r.push(P.adj[k][j] / P.adj[k][j - 1] - 1); return r.every(Number.isFinite) ? sdv(r) : NaN; };
  const wm: Record<Wt, number[]> = { equal: [], invvol: [], voltarget: [] };
  const turns: Record<Wt, number[]> = { equal: [], invvol: [], voltarget: [] };
  const bench: number[] = [], dates: number[] = [];
  const prevW: Record<Wt, Map<number, number>> = { equal: new Map(), invvol: new Map(), voltarget: new Map() };
  let activeN = 0;
  const trailing: number[] = [];
  idxs.forEach((i, j) => {
    const univ = Array.from({ length: K }, (_, k) => fwd(k, i)).filter(Number.isFinite) as number[];
    const b = mean(univ); bench.push(b); dates.push(P.dates[i]);
    const wts = weightsFor(j);
    const sc = scoreAt(i, wts);
    (Object.keys(wm) as Wt[]).forEach((kind) => {
      if (!sc) { wm[kind].push(b); turns[kind].push(0); return; }
      const order = sc.ks.map((k, q) => [k, sc.sc[q]] as const).sort((a, c) => c[1] - a[1]);
      const take = Math.max(5, Math.floor(order.length * cfg.quantile));
      const top = order.slice(0, take).map((x) => x[0]).filter((k) => Number.isFinite(fwd(k, i)));
      let w = top.map(() => 1 / top.length);
      if (kind !== "equal") { const iv = top.map((k) => 1 / (vol60(k, i) || NaN)); const ok = iv.every(Number.isFinite); if (ok) { const s = iv.reduce((a, c) => a + c, 0); w = iv.map((x) => x / s); } }
      let lev = 1;
      if (kind === "voltarget" && trailing.length >= 4) { const rv = sdv(trailing.slice(-12)) * Math.sqrt(ppy); if (rv > 0) lev = Math.min(1, cfg.targetVol / rv); }
      const cur = new Map(top.map((k, q) => [k, w[q] * lev]));
      let l1 = 0; const keys = new Set([...cur.keys(), ...prevW[kind].keys()]); keys.forEach((k) => { l1 += Math.abs((cur.get(k) ?? 0) - (prevW[kind].get(k) ?? 0)); });
      prevW[kind] = cur; turns[kind].push(l1 / 2);
      const gross = top.reduce((s, k, q) => s + w[q] * lev * fwd(k, i), 0) - l1 * (cfg.costRoundTrip / 2);
      wm[kind].push(gross);
      if (kind === "equal") trailing.push(gross);
    });
    if (sc) activeN++;
  });
  const split = Math.floor(idxs.length * (1 - cfg.oosFraction));
  const mk = (r: number[], t: number[]) => ({ full: perf(r, bench, ppy, t), oos: perf(r.slice(split), bench.slice(split), ppy, t.slice(split)) });
  const perfAll = { equal: mk(wm.equal, turns.equal), invvol: mk(wm.invvol, turns.invvol), voltarget: mk(wm.voltarget, turns.voltarget), bench: mk(bench, bench.map(() => 0)) };
  const cum = (r: number[]) => r.reduce<number[]>((a, x) => (a.push((a[a.length - 1] ?? 1) * (1 + x)), a), []);
  // bootstrap blok (stasioner) untuk selisih return luar-sampel strategi equal vs universe
  const ex = wm.equal.slice(split).map((x, q) => x - bench[split + q]);
  const r = rng(20260101); const sims = 1000; const bm: number[] = [];
  for (let s = 0; s < sims && ex.length >= 6; s++) { const d: number[] = []; let p = Math.floor(r() * ex.length); while (d.length < ex.length) { if (r() < 1 / 3) p = Math.floor(r() * ex.length); d.push(ex[p % ex.length]); p++; } bm.push(mean(d)); }
  bm.sort((a, b) => a - b);
  const boot = { meanExcess: mean(ex), lo: bm.length ? bm[Math.floor(bm.length * 0.025)] : NaN, hi: bm.length ? bm[Math.floor(bm.length * 0.975)] : NaN, pPos: bm.length ? bm.filter((x) => x > 0).length / bm.length : NaN, n: ex.length };
  const sr = sdv(wm.equal.slice(split)) > 0 ? mean(wm.equal.slice(split)) / sdv(wm.equal.slice(split)) : NaN;
  const T = ex.length;
  const sr0 = trialsTotal > 1 ? Math.sqrt(1 / Math.max(1, T - 1)) * 1.6 * Math.sqrt(Math.log(trialsTotal)) / 1.2 : 0;
  const psr = Number.isFinite(sr) && T > 8 ? normCdf(((sr - sr0) * Math.sqrt(T - 1)) / Math.sqrt(1 + 0.5 * sr * sr)) : null;
  const meanTurn = mean(turns.equal.slice(split));
  const stress = { excessDoubleCost: oosExAnn(0) - meanTurn * cfg.costRoundTrip * ppy, excessNoCost: oosExAnn(0) + meanTurn * cfg.costRoundTrip * ppy };
  function oosExAnn(_: number) { return mean(ex) * ppy; }
  // keputusan jujur
  const reasons: string[] = [];
  const oosEx = boot.meanExcess * ppy;
  let label: CompResult["verdict"]["label"] = "belum terbukti";
  if (activeN < Math.max(8, idxs.length * 0.3)) { label = "tidak ada keunggulan"; reasons.push(`Strategi hanya aktif ${activeN} dari ${idxs.length} periode karena faktor tidak punya bukti IC (|t|<1).`); }
  else if (Number.isFinite(boot.pPos) && boot.pPos >= 0.975 && boot.lo > 0 && (psr ?? 0) >= 0.9) { label = "indikasi kuat"; reasons.push(`Luar-sampel unggul ${(oosEx * 100).toFixed(1)}%/tahun; selang bootstrap 95% (${(boot.lo * ppy * 100).toFixed(1)}% … ${(boot.hi * ppy * 100).toFixed(1)}%/tahun) di atas nol; PSR ${(psr! * 100).toFixed(0)}% setelah koreksi ${trialsTotal} hipotesis.`); }
  else if (Number.isFinite(boot.pPos) && boot.pPos >= 0.9 && oosEx > 0) { label = "indikasi lemah"; reasons.push(`Luar-sampel unggul ${(oosEx * 100).toFixed(1)}%/tahun tetapi peluang unggul hanya ${(boot.pPos * 100).toFixed(0)}% (perlu ≥97,5%).`); }
  else if (oosEx <= 0) { label = "tidak ada keunggulan"; reasons.push(`Luar-sampel tidak mengalahkan rata-rata universe (${(oosEx * 100).toFixed(1)}%/tahun).`); }
  else reasons.push(`Unggul ${(oosEx * 100).toFixed(1)}%/tahun tetapi tidak lolos uji bootstrap (peluang ${(boot.pPos * 100).toFixed(0)}%).`);
  reasons.push(`Sampel luar-sampel hanya ${boot.n} periode rebalance; hasil sedikit periode mudah menipu.`);
  // monitor peluruhan: selisih return 8 periode terakhir vs periode sebelumnya (aturan terukur)
  const allEx = wm.equal.map((q, i) => q - bench[i]);
  const NR = Math.min(8, Math.floor(allEx.length / 3));
  const recent = NR >= 4 ? mean(allEx.slice(-NR)) * ppy : NaN, prior = NR >= 4 ? mean(allEx.slice(0, -NR)) * ppy : NaN;
  const sdEx = sdv(allEx.slice(0, -NR || undefined));
  const zRecent = Number.isFinite(recent) && sdEx > 0 ? (mean(allEx.slice(-NR)) / (sdEx / Math.sqrt(NR))) : NaN;
  let dStatus: CompResult["decay"]["status"] = "DATA KURANG", dReason = "Riwayat rebalance terlalu pendek untuk menilai peluruhan.";
  if (Number.isFinite(recent)) {
    if (prior <= 0 && recent <= 0) { dStatus = "INVALIDATED"; dReason = "Tidak unggul sejak awal maupun belakangan ini."; }
    else if (recent < 0 && zRecent < -2) { dStatus = "INVALIDATED"; dReason = `Keunggulan berbalik negatif signifikan (z ${zRecent.toFixed(1)}).`; }
    else if (recent < prior * 0.5 && recent < 0) { dStatus = "DECAYING"; dReason = "Kinerja terbaru negatif dan kurang dari separuh rata-rata historis."; }
    else if (recent < prior * 0.5) { dStatus = "WATCH"; dReason = "Keunggulan terbaru kurang dari separuh rata-rata historis."; }
    else { dStatus = "HEALTHY"; dReason = "Keunggulan terbaru sebanding dengan historisnya."; }
  }
  // sekarang
  const iNow = n - 1;
  const jNow = idxs.length; // semua IC yang selesai sebelum sekarang dipakai
  const wNow = FACTORS.map((F, fi) => {
    const past = icAt[fi].filter((x, p) => idxs[p] + cfg.horizon <= iNow && Number.isFinite(x));
    if (past.length < cfg.minPastIc) return { m: 0, t: 0, w: 0 };
    const m = mean(past), s = sdv(past), t = s > 0 ? (m / s) * Math.sqrt(past.length) : 0;
    return { m, t, w: Math.abs(t) >= 1 ? m : 0 };
  });
  void jNow;
  const scNow = scoreAt(iNow, wNow);
  const picks: Pick[] = [];
  const portfolios: PortfolioW[] = [];
  if (scNow) {
    const sumAbs = scNow.sumAbs;
    const order = scNow.ks.map((k, q) => ({ k, q, s: scNow.sc[q] })).sort((a, b) => b.s - a.s).slice(0, 15);
    const prevSc = iNow - cfg.rebalance > cfg.minHistory ? scoreAt(iNow - cfg.rebalance, wNow) : null;
    const prevOrder = prevSc ? prevSc.ks.map((k, q) => [k, prevSc.sc[q]] as const).sort((a, b) => b[1] - a[1]).map((x) => x[0]) : [];
    order.forEach(({ k, q, s }) => {
      const v: number[] = []; for (let j = iNow - 59; j <= iNow; j++) v.push(P.vol[k][j] * P.c[k][j]);
      picks.push({ prevRank: prevOrder.indexOf(k) >= 0 ? prevOrder.indexOf(k) + 1 : null, code: P.codes[k], sector: P.sectors[k], score: s, contrib: FACTORS.map((F, fi) => ({ id: F.id, z: scNow.zf[fi][q], w: wNow[fi].w / sumAbs })).filter((c) => c.w !== 0), ret1m: P.adj[k][iNow] / P.adj[k][iNow - 21] - 1, value60: v.every(Number.isFinite) ? mean(v) : null, vol60: vol60(k, iNow) * Math.sqrt(245) });
    });
    const ks = order.map((x) => x.k);
    const R = ks.map((k) => { const r: number[] = []; for (let j = iNow - 119; j <= iNow; j++) r.push(P.adj[k][j] / P.adj[k][j - 1] - 1); return r; });
    if (R.every((r) => r.every(Number.isFinite))) {
      const C = covMatrix(R);
      const mkP = (name: string, w: number[]): PortfolioW => {
        const sec = new Map<string, number>(); ks.forEach((k, i) => sec.set(P.sectors[k] ?? "?", (sec.get(P.sectors[k] ?? "?") ?? 0) + w[i]));
        const top = [...sec.entries()].sort((a, b) => b[1] - a[1])[0];
        let cs = 0, cn = 0; for (let a = 0; a < ks.length; a++) for (let b = a + 1; b < ks.length; b++) { cs += C[a][b] / Math.sqrt(C[a][a] * C[b][b]); cn++; }
        return { name, w: ks.map((k, i) => ({ code: P.codes[k], w: w[i] })).sort((a, b) => b.w - a.w), vol: portVol(C, w), avgCorr: cn ? cs / cn : null, topSector: top ? { name: top[0], w: top[1] } : null };
      };
      const ew = ks.map(() => 1 / ks.length);
      const iv = ks.map((_, i) => 1 / Math.sqrt(C[i][i])); const ivs = iv.reduce((a, b) => a + b, 0);
      portfolios.push(mkP("Equal weight", ew), mkP("Inverse volatility", iv.map((x) => x / ivs)), mkP("Risk parity (ERC)", ercWeights(C)), mkP("Minimum variance", minVarWeights(C)));
    }
  }
  // rezim pasar
  let above = 0, tot = 0; const r63: number[] = [];
  for (let k = 0; k < K; k++) { const a = P.adj[k]; if (iNow >= 200 && Number.isFinite(a[iNow])) { let s = 0, c = 0; for (let j = iNow - 199; j <= iNow; j++) if (Number.isFinite(a[j])) { s += a[j]; c++; } if (c > 150) { tot++; if (a[iNow] > s / c) above++; } } const x = a[iNow] / a[iNow - 63] - 1; if (Number.isFinite(x)) r63.push(x); }
  const breadth = tot ? above / tot : null, m63 = r63.length ? mean(r63) : null;
  const regimeLabel = breadth == null || m63 == null ? "data kurang" : breadth > 0.6 && m63 > 0 ? "risk-on" : breadth < 0.4 && m63 < 0 ? "risk-off" : "netral";
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  const plain = { headline: "", points: [] as string[] };
  plain.headline = label === "indikasi kuat" ? "Metode ini menunjukkan keunggulan yang layak dipantau terus." : label === "indikasi lemah" ? "Ada petunjuk keunggulan, tetapi belum cukup yakin." : label === "belum terbukti" ? "Belum ada bukti metode ini mengalahkan pasar." : "Metode ini tidak terbukti mengalahkan pasar, jadi jangan dijadikan dasar keputusan.";
  plain.points.push(`Selama periode uji yang tidak dipakai untuk melatih, strategi ini ${oosEx >= 0 ? "unggul" : "kalah"} ${pct(Math.abs(oosEx))} per tahun dari rata-rata ${K} saham besar, sudah dikurangi biaya transaksi.`);
  plain.points.push(Number.isFinite(boot.pPos) ? `Setelah diuji ribuan kali dengan data diacak ulang, peluang keunggulan ini bukan kebetulan adalah ${(boot.pPos * 100).toFixed(0)}% (dianggap meyakinkan bila di atas 97,5%).` : "Data uji terlalu sedikit untuk menilai apakah ini kebetulan.");
  plain.points.push(`Jika biaya transaksi dua kali lipat, selisihnya menjadi ${pct(stress.excessDoubleCost)} per tahun${stress.excessDoubleCost < 0 ? ", artinya keunggulan hilang bila biaya sebenarnya lebih besar" : ""}.`);
  plain.points.push(`Hanya saham dengan nilai transaksi rata-rata di atas Rp${(cfg.minValue / 1e9).toFixed(0)} miliar per hari yang dihitung, supaya hasilnya masih bisa dibeli dan dijual.`);
  return {
    version: "aqta-composite-1.1", asOf: o.asOf ?? Date.now(), cfg, universe: { n: K, from: P.dates[0], to: P.dates[n - 1] },
    weightsNow: FACTORS.map((F, fi) => ({ id: F.id, name: F.name, w: wNow[fi].w, pastIc: wNow[fi].m, pastT: wNow[fi].t })),
    perf: perfAll, curve: { dates, equal: cum(wm.equal), invvol: cum(wm.invvol), voltarget: cum(wm.voltarget), bench: cum(bench) },
    active: { n: activeN, of: idxs.length }, stress, plain, decay: { status: dStatus, recent, prior, nRecent: NR, reason: dReason }, oosStart: dates[split] ?? 0, boot, psr, trialsTotal, verdict: { label, reasons },
    regime: { breadth200: breadth, ret63: m63, label: regimeLabel }, picks, portfolios,
    limits: [
      "Bobot faktor dilatih walk-forward: hanya IC yang return majunya sudah selesai sebelum tanggal rebalance. Faktor tanpa bukti diberi bobot nol.",
      "Universe = 150 emiten terbesar saat ini (bias survivorship, cenderung terlalu optimistis). Harga Yahoo tidak resmi.",
      `Biaya ${(cfg.costRoundTrip * 100).toFixed(2)}% per perputaran penuh dihitung dari perubahan bobot; slippage nyata, batas ARA/ARB, dan lot belum dimodelkan.`,
      "Papan ide adalah hasil aturan statistik, bukan rekomendasi beli. Hasil historis bukan prediksi.",
    ],
  };
}
