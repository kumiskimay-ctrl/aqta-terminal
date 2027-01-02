/**
 * Uji data lama strategi pemindai seluruh koin, dengan mesin posisi yang sama dengan latihan.
 * Yang TIDAK bisa diuji (riwayatnya tidak tersedia): kerangka 5m dan 15m, minat terbuka, buku order, selisih harga,
 * dan funding asli (dipakai angka tetap). Harga memakai riwayat spot sebagai pengganti kontrak.
 */
import { DEFAULT_CONFIG, type Config } from "./config";
import { replay, type Summary } from "./report";
import { compound, dsrOf, NEED_RESEARCH, stats, WF, type Check, type EnginePending, type EngineVerdict, type Experiment } from "./research";
import { analyze, decisionsFrom, ENTRY_SCORE, judge, view, type Opportunity, type TfView } from "./scanner";
import { MIN_BARS, readMarket, type Bar, type Market } from "./strategy";
import { pbo } from "../quant/pbo";
import { walkForward } from "../quant/backtest";
import { mean, std } from "../quant/math";

const HOUR = 3_600_000, DAY = 24 * HOUR, WINDOW = 250, FUNDING = 0.0001;
/** jumlah koin teramai (dinilai pada saat itu, bukan sekarang) yang boleh dibuka */
export const SCAN_TOP = 15;

/** Koin yang pernah masuk N teramai pada suatu awal bulan, memakai data harian yang tersedia SAAT ITU. */
export function everTop(daily: Record<string, Bar[]>, top = SCAN_TOP, months = 40): string[] {
  const end = Math.max(...Object.values(daily).map((b) => b[b.length - 1]?.t ?? 0));
  const out = new Set<string>();
  for (let m = 0; m < months; m++) {
    const t = end - m * 30 * DAY;
    Object.entries(daily)
      .map(([coin, bars]) => {
        const past = bars.filter((b) => b.t <= t && b.t > t - 30 * DAY);
        return { coin, v: past.length >= 20 ? past.reduce((a, b) => a + b.v, 0) : 0 };
      })
      .filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, top).forEach((x) => out.add(x.coin));
  }
  return [...out];
}

function resample(bars: Bar[], ms: number) {
  const out: Bar[] = [], closedAt: number[] = [];
  let cur: Bar | null = null;
  bars.forEach((b) => {
    const t = Math.floor(b.t / ms) * ms;
    if (!cur || cur.t !== t) cur = { t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, tb: b.tb };
    else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; cur.v += b.v; cur.tb += b.tb; }
    // lilin besar baru dipakai setelah jam terakhirnya tutup (tanpa mengintip masa depan)
    if (b.t + HOUR >= t + ms) { out.push(cur); closedAt.push(b.t); }
  });
  return { out, closedAt };
}

interface Feat { at: Map<number, number>; score: Float32Array; atr: Float64Array; price: Float64Array; liq: Float64Array; vol: Float32Array; h4: Float32Array; d1: Float32Array; vol30d: Float64Array }

/** Nilai pemindai untuk setiap jam satu koin; hanya memakai lilin yang sudah tutup pada jam itu. */
export function features(coin: string, bars: Bar[], cfg: Config = DEFAULT_CONFIG): Feat {
  const n = bars.length;
  const f: Feat = { at: new Map(), score: new Float32Array(n), atr: new Float64Array(n), price: new Float64Array(n), liq: new Float64Array(n), vol: new Float32Array(n), h4: new Float32Array(n), d1: new Float32Array(n), vol30d: new Float64Array(n) };
  const big = (["4h", "1d"] as const).map((tf) => ({ tf, ...resample(bars, tf === "4h" ? 4 * HOUR : DAY), k: 0, v: null as TfView | null }));
  let sum = 0;
  for (let i = 0, from = 0; i < n; i++) {
    sum += bars[i].v;
    while (bars[from].t <= bars[i].t - 30 * DAY) sum -= bars[from++].v;
    f.vol30d[i] = i >= 24 * 20 ? sum / 30 : 0; // rata-rata volume harian 30 hari terakhir
    for (const b of big) {
      let moved = false;
      while (b.k < b.closedAt.length && b.closedAt[b.k] <= bars[i].t) { b.k++; moved = true; }
      if (moved) b.v = view(b.out.slice(Math.max(0, b.k - WINDOW), b.k));
    }
    if (i < MIN_BARS - 1) continue;
    const main = bars.slice(Math.max(0, i + 1 - WINDOW), i + 1);
    const o = analyze(coin, { "1h": main }, { funding: FUNDING }, cfg, 0, { "4h": big[0].v, "1d": big[1].v });
    if (!o) continue;
    f.at.set(bars[i].t, i);
    f.score[i] = o.score; f.atr[i] = o.atr; f.price[i] = o.price; f.liq[i] = o.liq; f.vol[i] = o.vol;
    f.h4[i] = big[0].v?.score ?? 0; f.d1[i] = big[1].v?.score ?? 0;
  }
  return f;
}

/** Keputusan pemindai pada jam `t`, dengan aturan yang sama dengan pemindai langsung. */
export function scanSignals(data: Record<string, Bar[]>, feats: Record<string, Feat>, ref: string, cfg: Config, entry = ENTRY_SCORE, top = SCAN_TOP) {
  let refAt = 0, last = -1, market: Market = { regime: "datar", pStress: 0, scale: 1 };
  const bars = data[ref];
  return (t: number, held: Record<string, number>) => {
    if (t < last) { refAt = 0; }
    last = t;
    while (refAt < bars.length && bars[refAt].t <= t) refAt++;
    if (refAt >= MIN_BARS) market = readMarket(bars.slice(Math.max(0, refAt - 600), refAt));
    const now = Object.entries(feats).flatMap(([coin, f]) => { const i = f.at.get(t); return i === undefined ? [] : [{ coin, f, i }]; });
    const allowed = new Set([...now].sort((a, b) => b.f.vol30d[b.i] - a.f.vol30d[a.i]).slice(0, top).filter((x) => x.f.vol30d[x.i] > 0).map((x) => x.coin));
    const list = now.filter((x) => allowed.has(x.coin) || held[x.coin]).map(({ coin, f, i }) => {
      const v = judge(f.score[i], f.atr[i], f.price[i], { "4h": f.h4[i], "1d": f.d1[i] }, FUNDING, undefined, cfg, entry);
      return { coin, price: f.price[i], atr: f.atr[i], score: f.score[i], ...v, rank: Math.abs(f.score[i]) * Math.max(0, v.netR), liq: f.liq[i], vol: f.vol[i], tags: [] } as unknown as Opportunity;
    });
    return { market, decisions: decisionsFrom(list, market, held) };
  };
}

const VARIANTS: [string, number, Partial<Config>][] = [
  ["bawaan", ENTRY_SCORE, {}], ["ambang longgar", 0.35, {}], ["ambang ketat", 0.55, {}],
  ["stop sempit", ENTRY_SCORE, { stopAtr: 2 }], ["stop lebar", ENTRY_SCORE, { stopAtr: 3.5 }],
  ["target dekat", ENTRY_SCORE, { takeProfitR: 1.5 }], ["target jauh", ENTRY_SCORE, { takeProfitR: 3 }],
];

export interface ScanPending extends EnginePending { coins: number; dead: number }

export async function testScanner(data: Record<string, Bar[]>, log: (e: Experiment) => void, sr: number[], config: Config): Promise<ScanPending | null> {
  const coins = Object.keys(data);
  if (!coins.length) return null;
  const end = Math.max(...coins.map((c) => data[c][data[c].length - 1].t));
  // jam acuan: koin dengan riwayat terpanjang yang masih hidup
  const ref = [...coins].filter((c) => data[c][data[c].length - 1].t >= end - 2 * DAY).sort((a, b) => data[b].length - data[a].length)[0];
  const feats = Object.fromEntries(coins.map((c) => [c, features(c, data[c], config)]));
  const run = (entry: number, change: Partial<Config>, delay = 0) => {
    const cfg = { ...config, ...change };
    return replay(data, cfg, { stress: 2, delay, ref, signals: scanSignals(data, feats, ref, cfg, entry) });
  };
  const runs: { name: string; change: Partial<Config>; s: Summary }[] = [];
  for (const [name, entry, change] of VARIANTS) runs.push({ name, change: { ...change }, s: await run(entry, change) });
  const late = await run(ENTRY_SCORE, {}, 1);
  const base = runs[0].s, T = base.daily.length;
  if (T < WF.train + WF.purge + WF.test) return null;
  for (const r of runs) {
    const s = stats(r.s.daily);
    sr.push(s.sharpe / Math.sqrt(365));
    log({ tf: "1h", family: "Pemindai seluruh koin", id: r.name, params: r.change, sharpe: s.sharpe, ret: r.s.ret, maxDd: r.s.maxDd });
  }
  const wf = walkForward(runs.map((r) => ({ id: r.name, params: {}, r: r.s.daily })), T, { minTrain: WF.train, test: WF.test, purge: WF.purge });
  const b = data[ref];
  let gaps = 0;
  for (let i = 1; i < b.length; i++) gaps += Math.max(0, Math.round((b[i].t - b[i - 1].t) / HOUR) - 1);
  return {
    tf: "1h", base: base.daily, walk: compound(wf.oosR), delayed: compound(late.daily), roundTrips: base.roundTrips,
    neighbours: runs.filter((r) => compound(r.s.daily) > 0).length / runs.length, pbo: pbo(runs.map((r) => r.s.daily))?.pbo ?? null,
    years: (b[b.length - 1].t - b[0].t) / (365 * DAY), gaps: gaps / b.length, killed: base.killed !== null, days: base.days,
    coins: coins.length, dead: coins.filter((c) => data[c][data[c].length - 1].t < end - 30 * DAY).length,
  };
}

export interface ScanVerdict extends EngineVerdict { coins: number; dead: number }
export function judgeScanner(p: ScanPending, trials: number[]): ScanVerdict {
  const base = stats(p.base), dsr = dsrOf(p.base, trials);
  const checks: Check[] = [
    { id: "cost2x", label: "Uji: untung dengan biaya dobel", ok: base.ret > 0 },
    { id: "walk", label: "Uji: walk-forward untung", ok: p.walk > 0 },
    { id: "dsr", label: "Uji: bukan kebetulan setelah dikoreksi (DSR)", ok: (dsr ?? 0) >= NEED_RESEARCH.dsr },
    { id: "pbo", label: "Uji: parameter tidak terlalu dipaskan (PBO)", ok: p.pbo !== null && p.pbo <= NEED_RESEARCH.pbo },
    { id: "recent", label: "Uji: untung 2 tahun terakhir", ok: base.recent > 0 },
    { id: "neighbours", label: "Uji: tidak bergantung satu parameter", ok: p.neighbours >= NEED_RESEARCH.neighbours },
    { id: "delay", label: "Uji: tetap untung bila order terlambat", ok: p.delayed > 0 },
    { id: "brake", label: "Uji: rem 15% tidak pernah tersentuh", ok: !p.killed },
    { id: "data", label: "Uji: data minimal 3 tahun dan hampir tanpa lubang", ok: p.years >= NEED_RESEARCH.years && p.gaps <= NEED_RESEARCH.gaps },
    { id: "trades", label: `Uji: minimal ${NEED_RESEARCH.trades} transaksi selesai`, ok: p.roundTrips >= NEED_RESEARCH.trades },
    { id: "bias", label: "Uji: koin yang sudah dihapus bursa ikut diuji", ok: p.dead >= 3 },
  ];
  return { tf: p.tf, base, walk: p.walk, delayed: p.delayed, roundTrips: p.roundTrips, neighbours: p.neighbours, pbo: p.pbo, dsr, mean: p.base.length ? mean(p.base) : 0, sd: p.base.length > 1 ? std(p.base) : 0, checks, passed: checks.every((c) => c.ok), coins: p.coins, dead: p.dead };
}
