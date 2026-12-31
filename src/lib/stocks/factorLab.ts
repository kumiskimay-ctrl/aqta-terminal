/**
 * Riset faktor saham IDX (murni, deterministik, tanpa I/O). Metodologi:
 * - faktor dihitung hanya dari data sampai tanggal rebalance t; return maju diukur setelah t (tanpa look-ahead);
 * - IC = korelasi peringkat (Spearman) faktor vs return maju; ICIR, t-stat, hit rate;
 * - kuintil, spread, long-only dengan biaya dari turnover (biaya dapat diatur);
 * - pemisahan kronologis dalam-sampel/luar-sampel, peluruhan menurut horizon, kinerja per rezim pasar;
 * - koreksi uji berganda (Bonferroni) memakai JUMLAH SELURUH hipotesis yang pernah dicatat, bukan hanya yang tampil.
 * Keterbatasan wajib ditampilkan: universe = emiten yang ada sekarang (bias survivorship), harga Yahoo (tidak resmi).
 */
export interface Px { code: string; sector: string | null; t: number[]; c: number[]; adj: number[]; vol: number[] }
export const CODE_VERSION = "aqta-factor-1.0";

export interface FactorDef { id: string; name: string; hyp: string }
export const FACTORS: FactorDef[] = [
  { id: "mom12_1", name: "Momentum 12-1 bulan", hyp: "Saham yang naik dalam 12 bulan (tanpa bulan terakhir) cenderung terus unggul." },
  { id: "mom6_1", name: "Momentum 6-1 bulan", hyp: "Saham yang naik dalam 6 bulan (tanpa bulan terakhir) cenderung terus unggul." },
  { id: "rev1m", name: "Pembalikan 1 bulan", hyp: "Saham yang turun tajam bulan lalu cenderung memantul." },
  { id: "lowvol", name: "Volatilitas rendah", hyp: "Saham dengan volatilitas 60 hari rendah memberi return disesuaikan risiko lebih baik." },
  { id: "downside", name: "Risiko turun rendah", hyp: "Saham dengan deviasi downside 60 hari rendah cenderung unggul." },
  { id: "liq", name: "Likuiditas tinggi", hyp: "Saham dengan nilai transaksi 60 hari tinggi cenderung lebih baik (atau lebih buruk) dari yang sepi." },
];
export const HORIZONS = [5, 21, 63];
export interface Config { rebalance: number; horizon: number; costRoundTrip: number; minNames: number; quantiles: number; oosFraction: number; minHistory: number }
export const DEFAULT_CONFIG: Config = { rebalance: 21, horizon: 21, costRoundTrip: 0.005, minNames: 30, quantiles: 5, oosFraction: 0.4, minHistory: 252 };

/* ---------- util statistik ---------- */
const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const sd = (a: number[]) => { if (a.length < 2) return NaN; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
export function ranks(v: number[]): number[] {
  const idx = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
  const r = new Array(v.length);
  for (let i = 0; i < idx.length;) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k][1]] = avg;
    i = j + 1;
  }
  return r;
}
export function pearson(a: number[], b: number[]): number {
  const ma = mean(a), mb = mean(b);
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < a.length; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : NaN;
}
export const spearman = (a: number[], b: number[]) => pearson(ranks(a), ranks(b));
/** CDF normal baku (Abramowitz-Stegun). */
export function normCdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989423 * Math.exp((-x * x) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
}
const pTwo = (t: number) => (Number.isFinite(t) ? 2 * (1 - normCdf(Math.abs(t))) : NaN);

/* ---------- panel ---------- */
export interface Panel { dates: number[]; codes: string[]; sectors: (string | null)[]; adj: number[][]; c: number[][]; vol: number[][] }
/** Susun semua saham ke kalender yang sama. Tanggal yang tidak ada pada satu saham = NaN (tidak diisi). */
export function buildPanel(px: Px[]): Panel {
  const cnt = new Map<number, number>();
  for (const p of px) for (const t of p.t) cnt.set(t, (cnt.get(t) ?? 0) + 1);
  const need = Math.max(5, Math.floor(px.length * 0.5));
  const dates = [...cnt.entries()].filter(([, n]) => n >= need).map(([t]) => t).sort((a, b) => a - b); // hari bursa = ≥50% saham diperdagangkan
  const pos = new Map(dates.map((t, i) => [t, i]));
  const mk = () => px.map(() => new Array<number>(dates.length).fill(NaN));
  const adj = mk(), c = mk(), vol = mk();
  px.forEach((p, k) => p.t.forEach((t, i) => { const j = pos.get(t); if (j != null) { adj[k][j] = p.adj[i]; c[k][j] = p.c[i]; vol[k][j] = p.vol[i]; } }));
  return { dates, codes: px.map((p) => p.code), sectors: px.map((p) => p.sector), adj, c, vol };
}

/** Nilai faktor saham k pada indeks waktu i, hanya dari data ≤ i. NaN bila tidak cukup data. */
export function factorValue(id: string, P: Panel, k: number, i: number): number {
  const a = P.adj[k];
  const ret = (j: number) => a[j] / a[j - 1] - 1;
  const win = (n: number) => { const r: number[] = []; for (let j = i - n + 1; j <= i; j++) { const x = ret(j); if (!Number.isFinite(x)) return null; r.push(x); } return r; };
  switch (id) {
    case "mom12_1": return i >= 252 ? a[i - 21] / a[i - 252] - 1 : NaN;
    case "mom6_1": return i >= 126 ? a[i - 21] / a[i - 126] - 1 : NaN;
    case "rev1m": return i >= 21 ? -(a[i] / a[i - 21] - 1) : NaN;
    case "lowvol": { const r = win(60); return r ? -sd(r) : NaN; }
    case "downside": { const r = win(60); return r ? -Math.sqrt(mean(r.map((x) => Math.min(x, 0) ** 2))) : NaN; }
    case "liq": { const v: number[] = []; for (let j = i - 59; j <= i; j++) { const x = P.vol[k][j] * P.c[k][j]; if (!Number.isFinite(x)) return NaN; v.push(x); } return Math.log(Math.max(1, mean(v))); }
  }
  return NaN;
}

export interface Obs { i: number; f: number[]; r: number[]; ks: number[] }
function observations(id: string, P: Panel, cfg: Config, horizon: number): Obs[] {
  const out: Obs[] = [];
  const n = P.dates.length;
  for (let i = cfg.minHistory; i + horizon < n; i += cfg.rebalance) {
    const f: number[] = [], r: number[] = [], ks: number[] = [];
    for (let k = 0; k < P.codes.length; k++) {
      const x = factorValue(id, P, k, i);
      const y = P.adj[k][i + horizon] / P.adj[k][i] - 1;
      if (Number.isFinite(x) && Number.isFinite(y)) { f.push(x); r.push(y); ks.push(k); }
    }
    if (f.length >= cfg.minNames) out.push({ i, f, r, ks });
  }
  return out;
}

/** Hilangkan rata-rata sektor (netral sektor). */
function neutralize(v: number[], ks: number[], P: Panel): number[] {
  const g = new Map<string, number[]>();
  ks.forEach((k, j) => { const s = P.sectors[k] ?? "?"; (g.get(s) ?? g.set(s, []).get(s)!).push(v[j]); });
  const m = new Map([...g].map(([s, a]) => [s, mean(a)]));
  return v.map((x, j) => x - (m.get(P.sectors[ks[j]] ?? "?") ?? 0));
}

/** Arah faktor ditetapkan dari dalam-sampel saja; memakai seluruh sampel membocorkan data uji ke pilihan arah dan membuat faktor yang berbalik tanda lolos uji luar-sampel. */
export function pickDirection(isMean: number, fullMean: number): 1 | -1 {
  const m = Number.isFinite(isMean) && isMean !== 0 ? isMean : fullMean;
  return m >= 0 ? 1 : -1;
}

export interface IcStats { n: number; mean: number; sd: number; icir: number; t: number; p: number; hit: number }
export function icStats(ic: number[]): IcStats {
  const x = ic.filter(Number.isFinite);
  const m = mean(x), s = sd(x);
  const icir = s > 0 ? m / s : NaN;
  const t = icir * Math.sqrt(x.length);
  return { n: x.length, mean: m, sd: s, icir, t, p: pTwo(t), hit: x.length ? x.filter((v) => v > 0).length / x.length : NaN };
}

export type Status = "HEALTHY" | "WATCH" | "DECAYING" | "INVALIDATED";
export interface FactorResult {
  id: string; name: string; hyp: string;
  full: IcStats; sectorNeutral: IcStats; inSample: IcStats; outSample: IcStats;
  direction: 1 | -1;
  pBonf: number; trialsTotal: number;
  decay: { horizon: number; ic: number }[];
  regime: { bull: { n: number; ic: number }; bear: { n: number; ic: number } };
  quantiles: number[]; // return rata-rata per periode tiap kuantil (rendah → tinggi faktor)
  spread: { mean: number; sd: number; sharpeAnn: number; t: number };
  longOnly: { netExcessAnn: number; turnover: number; cagrNet: number; maxDD: number; sharpeNet: number };
  dsr: { prob: number | null; sr0: number; trials: number; note: string };
  curve: { dates: number[]; q: number[][]; spread: number[]; longNet: number[]; bench: number[] };
  rollingIc: { date: number; ic: number }[];
  status: Status; reasons: string[];
}
export interface LabResult {
  version: string; dataVersion: string; asOf: number; config: Config;
  universe: { n: number; from: number; to: number; days: number };
  factors: FactorResult[]; limits: string[]; trialsTotal: number;
}

function maxDd(eq: number[]) { let p = eq[0], m = 0; for (const e of eq) { p = Math.max(p, e); m = Math.max(m, (p - e) / p); } return m; }
function skewKurt(a: number[]) { const m = mean(a), s = sd(a); if (!(s > 0)) return { sk: 0, ku: 3 }; const n = a.length; return { sk: a.reduce((t, x) => t + ((x - m) / s) ** 3, 0) / n, ku: a.reduce((t, x) => t + ((x - m) / s) ** 4, 0) / n }; }

export function runFactorLab(P: Panel, cfg: Config = DEFAULT_CONFIG, o: { trialsTotal?: number; asOf?: number } = {}): LabResult {
  const n = P.dates.length;
  const ppy = 245 / cfg.rebalance;
  const trialsTotal = Math.max(o.trialsTotal ?? FACTORS.length, FACTORS.length);
  // rezim pasar: return rata-rata universe 63 hari terakhir pada tanggal rebalance
  const mkt = (i: number) => { const r: number[] = []; for (let k = 0; k < P.codes.length; k++) { const x = P.adj[k][i] / P.adj[k][i - 63] - 1; if (Number.isFinite(x)) r.push(x); } return mean(r); };
  const results: FactorResult[] = FACTORS.map((F) => {
    const obs = observations(F.id, P, cfg, cfg.horizon);
    const ic = obs.map((o2) => spearman(o2.f, o2.r));
    const icN = obs.map((o2) => spearman(neutralize(o2.f, o2.ks, P), neutralize(o2.r, o2.ks, P)));
    const split = Math.floor(obs.length * (1 - cfg.oosFraction));
    const full = icStats(ic);
    const IS = icStats(ic.slice(0, split)), OOS = icStats(ic.slice(split));
    const dir = pickDirection(IS.mean, full.mean);
    const decay = HORIZONS.map((h) => ({ horizon: h, ic: mean(observations(F.id, P, cfg, h).map((o2) => spearman(o2.f, o2.r)).filter(Number.isFinite)) }));
    const reg = obs.map((o2) => mkt(o2.i));
    const sel = (bull: boolean) => ic.filter((_, j) => Number.isFinite(reg[j]) && (reg[j] > 0) === bull);
    const bullIc = sel(true), bearIc = sel(false);
    // kuantil
    const Q = cfg.quantiles;
    const qRet: number[][] = Array.from({ length: Q }, () => []);
    const spread: number[] = [], longNet: number[] = [], bench: number[] = [], dates: number[] = [];
    let prevTop: Set<number> | null = null;
    const turns: number[] = [];
    obs.forEach((o2) => {
      const order = o2.f.map((_, j) => j).sort((a, b) => o2.f[a] - o2.f[b]);
      const per = order.length / Q;
      const grp = (g: number) => order.slice(Math.floor(g * per), Math.floor((g + 1) * per));
      const means = Array.from({ length: Q }, (_, g) => mean(grp(g).map((j) => o2.r[j])));
      means.forEach((m, g) => qRet[g].push(m));
      const topIdx = dir === 1 ? Q - 1 : 0, botIdx = dir === 1 ? 0 : Q - 1;
      const top = new Set(grp(topIdx).map((j) => o2.ks[j]));
      const turn = prevTop ? [...top].filter((k) => !prevTop!.has(k)).length / top.size : 1;
      turns.push(turn); prevTop = top;
      spread.push(means[topIdx] - means[botIdx]);
      bench.push(mean(o2.r));
      longNet.push(means[topIdx] - turn * cfg.costRoundTrip);
      dates.push(P.dates[o2.i]);
    });
    const spSd = sd(spread), spM = mean(spread);
    const cum = (r: number[]) => r.reduce<number[]>((a, x) => (a.push((a[a.length - 1] ?? 1) * (1 + x)), a), []);
    const ln = cum(longNet), bn = cum(bench);
    const years = longNet.length / ppy;
    const exc = longNet.map((x, j) => x - bench[j]);
    const srNet = sd(longNet) > 0 ? (mean(longNet) / sd(longNet)) * Math.sqrt(ppy) : NaN;
    // status terukur
    const reasons: string[] = [];
    const pB = Math.min(1, full.p * trialsTotal);
    let status: Status = "WATCH";
    const oosSame = Number.isFinite(OOS.mean) && OOS.mean * dir > 0;
    const keep = Number.isFinite(OOS.mean) && Number.isFinite(IS.mean) && OOS.mean * dir >= 0.5 * IS.mean * dir;
    if (full.n < 12) reasons.push(`sampel hanya ${full.n} periode rebalance`);
    if (pB < 0.05 && oosSame && keep && IS.mean * dir > 0) { status = "HEALTHY"; reasons.push(`p terkoreksi ${trialsTotal} hipotesis = ${pB.toFixed(3)} (<0,05)`, "IC luar-sampel searah dan ≥ separuh dalam-sampel"); }
    else if (Math.abs(IS.t) >= 2 && !keep) { status = "DECAYING"; reasons.push(`IC dalam-sampel signifikan (t=${IS.t.toFixed(1)}) tetapi luar-sampel ${Number.isFinite(OOS.mean) ? OOS.mean.toFixed(3) : "n/a"} < separuhnya`); }
    else if (Math.abs(full.t) < 1 && !oosSame) { status = "INVALIDATED"; reasons.push(`tidak ada keunggulan prediktif (t=${full.t.toFixed(1)}) dan luar-sampel tidak searah`); }
    else reasons.push(pB >= 0.05 ? `tidak signifikan setelah koreksi ${trialsTotal} hipotesis (p=${pB.toFixed(2)})` : "belum konsisten luar-sampel");
    // DSR: peluang SR spread sungguh > SR terbaik yang diharapkan dari kebetulan di antara semua percobaan
    const srP = sd(spread) > 0 ? spM / sd(spread) : NaN;
    const { sk, ku } = skewKurt(spread);
    const T = spread.length;
    const sr0 = Math.sqrt(1 / Math.max(1, T - 1)) * (trialsTotal > 1 ? invNorm(1 - 1 / trialsTotal) * 0.9 : 0); // ambang kebetulan, varian SR ≈ 1/(T-1)
    const den = Math.sqrt(Math.max(1e-12, 1 - sk * srP + ((ku - 1) / 4) * srP * srP));
    const dsrProb = Number.isFinite(srP) && T > 12 ? normCdf(((srP - sr0) * Math.sqrt(T - 1)) / den) : null;
    return {
      id: F.id, name: F.name, hyp: F.hyp, full, sectorNeutral: icStats(icN), inSample: IS, outSample: OOS, direction: dir, pBonf: pB, trialsTotal,
      decay, regime: { bull: { n: bullIc.length, ic: mean(bullIc) }, bear: { n: bearIc.length, ic: mean(bearIc) } },
      quantiles: qRet.map(mean), spread: { mean: spM, sd: spSd, sharpeAnn: spSd > 0 ? (spM / spSd) * Math.sqrt(ppy) : NaN, t: spSd > 0 ? (spM / spSd) * Math.sqrt(spread.length) : NaN },
      longOnly: { netExcessAnn: mean(exc) * ppy, turnover: mean(turns), cagrNet: years > 0 && ln.length ? ln[ln.length - 1] ** (1 / years) - 1 : NaN, maxDD: ln.length ? maxDd([1, ...ln]) : NaN, sharpeNet: srNet },
      dsr: { prob: dsrProb, sr0, trials: trialsTotal, note: dsrProb == null ? "Sampel terlalu pendek untuk DSR" : `Dikoreksi untuk ${trialsTotal} hipotesis; SR per periode` },
      curve: { dates, q: qRet.map(cum), spread: cum(spread), longNet: ln, bench: bn },
      rollingIc: obs.map((o2, j) => ({ date: P.dates[o2.i], ic: ic.slice(Math.max(0, j - 11), j + 1).reduce((s, x) => s + x, 0) / Math.min(12, j + 1) })),
      status, reasons,
    };
  });
  const limits = [
    "Universe = emiten yang tercatat sekarang dan likuid; emiten yang sudah delisting tidak ada, jadi hasil cenderung terlalu optimistis (bias survivorship).",
    "Harga dari Yahoo Finance (tidak resmi, disesuaikan dividen dan pemecahan saham bila tersedia). Tidak ada data free float, fundamental, kepemilikan, atau broker yang berhistori panjang, jadi faktor jenis itu belum bisa diuji.",
    `Return maju ${cfg.horizon} hari, rebalance tiap ${cfg.rebalance} hari bursa. Biaya ${(cfg.costRoundTrip * 100).toFixed(2)}% per perputaran penuh; slippage, batas harga (ARA/ARB), dan lot belum dimodelkan.`,
    "Hasil historis bukan prediksi. Koreksi uji berganda memakai seluruh hipotesis yang pernah dicatat.",
  ];
  const from = P.dates[0] ?? 0, to = P.dates[n - 1] ?? 0;
  return { version: CODE_VERSION, dataVersion: `${P.codes.length}:${to}:${n}`, asOf: o.asOf ?? Date.now(), config: cfg, universe: { n: P.codes.length, from, to, days: n }, factors: results, limits, trialsTotal };
}

/** Invers CDF normal (Acklam). */
function invNorm(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  if (p < pl) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - pl) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  const q = p - 0.5, r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
