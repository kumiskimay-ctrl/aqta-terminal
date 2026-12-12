/** Inti kuantitatif tanpa dependensi. Semua nilai pada bar i hanya memakai data <= i. */
export interface QBar { t: number; o: number; h: number; l: number; c: number; v: number; tb: number | null; fund: number /* funding terakhir */; fundPaid: number /* dibayar di bar ini */ }
export const NAMES = ["Tren", "Momentum", "Order flow (taker delta)", "Funding"] as const;
const H = 12, ZW = 180, ICW = 360, THR = 1, COST = 0.0007; // fee 0,05% + slippage 0,02% per sisi

const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
const sd = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
const corr = (a: number[], b: number[]) => { const x = mean(a), y = mean(b), d = sd(a) * sd(b); return d ? mean(a.map((v, i) => (v - x) * (b[i] - y))) / d : 0; };
const clip = (x: number) => Math.max(-3, Math.min(3, x));

export function features(k: QBar[]) {
  let e20 = k[0].c, e50 = k[0].c, atr = k[0].h - k[0].l;
  const atrs: number[] = [], er: number[] = [];
  const raw = k.map((b, i) => {
    e20 += (b.c - e20) * (2 / 21); e50 += (b.c - e50) * (2 / 51);
    const p = k[i - 1]?.c ?? b.c;
    atr += (Math.max(b.h - b.l, Math.abs(b.h - p), Math.abs(b.l - p)) - atr) / 14;
    atrs.push(atr);
    let path = 0; for (let j = Math.max(1, i - 29); j <= i; j++) path += Math.abs(k[j].c - k[j - 1].c);
    er.push(path ? Math.abs(b.c - k[Math.max(0, i - 30)].c) / path : 0);
    const w = k.slice(Math.max(0, i - 19), i + 1), vol = w.reduce((s, x) => s + x.v, 0);
    const delta = vol && w.every((x) => x.tb !== null) ? w.reduce((s, x) => s + 2 * (x.tb as number) - x.v, 0) / vol : 0;
    return [(e20 - e50) / (atr || 1), (b.c - k[Math.max(0, i - H)].c) / (atr || 1), delta, b.fund];
  });
  const z = raw.map((r, i) => r.map((x, f) => { if (i < ZW) return 0; const w = raw.slice(i - ZW, i).map((y) => y[f]); const s = sd(w); return s > 1e-12 ? clip((x - mean(w)) / s) : 0; }));
  const regime = k.map((_, i) => { const w = atrs.slice(Math.max(0, i - ZW), i + 1).map((a, j) => a / k[Math.max(0, i - ZW) + j].c); const hiVol = atrs[i] / k[i].c > mean(w); return `${er[i] > 0.3 ? "Trending" : "Sideways"} / volatilitas ${hiVol ? "tinggi" : "rendah"}`; });
  return { z, atrs, regime };
}

/** Bobot = IC rolling (hanya outcome yang sudah terealisasi), dipotong untuk faktor yang saling berkorelasi. */
export function weightsAt(k: QBar[], z: number[][], i: number): number[] {
  const from = Math.max(ZW, i - H - ICW), idx: number[] = [];
  for (let j = from; j + H <= i; j++) idx.push(j);
  if (idx.length < 100) return NAMES.map(() => 0);
  const fwd = idx.map((j) => k[j + H].c / k[j].c - 1);
  const cols = NAMES.map((_, f) => idx.map((j) => z[j][f]));
  const noise = 1 / Math.sqrt(idx.length / H); // sampel efektif: outcome tumpang tindih
  const w = cols.map((c, f) => { const ic = corr(c, fwd); const shrunk = Math.sign(ic) * Math.max(0, Math.abs(ic) - 0.5 * noise); return shrunk / cols.reduce((s, o, g) => s + (g === f ? 1 : Math.abs(corr(c, o))), 0); });
  const tot = w.reduce((s, x) => s + Math.abs(x), 0);
  return w.map((x) => (tot ? x / tot : 0));
}

export interface QTrade { side: 1 | -1; r: number; regime: string; p: number; t: number }

export function walkForward(k: QBar[]) {
  const { z, atrs, regime } = features(k);
  const w = k.map((_, i) => weightsAt(k, z, i));
  const score = z.map((r, i) => r.reduce((s, x, f) => s + x * w[i][f], 0));
  const sz = score.map((s, i) => { const d = sd(score.slice(Math.max(0, i - ZW), i)); return d > 1e-9 ? s / d : 0; });
  const trades: QTrade[] = [];
  for (let i = ZW * 2; i < k.length - H - 1; i++) {
    if (Math.abs(sz[i]) < THR) continue;
    const side = sz[i] > 0 ? 1 : -1, entry = k[i + 1].o, risk = 1.5 * atrs[i];
    if (!(risk > 0)) continue;
    const sl = entry - side * risk, tp = entry + side * 2 * risk;
    let exit = k[i + H].c, j = i + 1, funding = 0;
    for (; j <= i + H; j++) {
      funding += side * k[j].fundPaid;
      // bila SL & TP sama-sama tersentuh, anggap SL lebih dulu (konservatif)
      if (side === 1 ? k[j].l <= sl : k[j].h >= sl) { exit = side === 1 ? Math.min(sl, k[j].o) : Math.max(sl, k[j].o); break; }
      if (side === 1 ? k[j].h >= tp : k[j].l <= tp) { exit = tp; break; }
    }
    const ret = side * (exit / entry - 1) - 2 * COST - funding;
    const prior = trades.filter((x) => x.side === side);
    const p = (prior.filter((x) => x.r > 0).length + 5) / (prior.length + 10);
    trades.push({ side, r: ret / (risk / entry), regime: regime[i], p, t: k[i].t });
    i = Math.min(j, i + H); // tidak ada posisi tumpang tindih
  }
  const last = k.length - 1;
  return { trades, score: sz[last], z: z[last], w: w[last], atr: atrs[last], regime: regime[last] };
}

export function stats(trades: QTrade[], years: number) {
  const n = trades.length; if (!n) return null;
  const r = trades.map((t) => t.r), wins = r.filter((x) => x > 0), loss = r.filter((x) => x <= 0);
  const wr = wins.length / n, den = 1 + 3.84 / n, mid = (wr + 1.92 / n) / den, half = (1.96 * Math.sqrt((wr * (1 - wr)) / n + 0.96 / (n * n))) / den;
  const dd = (a: number[]) => { let e = 1, pk = 1, m = 0; for (const x of a) { e *= 1 + 0.01 * x; pk = Math.max(pk, e); m = Math.max(m, 1 - e / pk); } return { m, e }; };
  let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const sims = Array.from({ length: 1000 }, () => Array.from({ length: n }, () => r[Math.floor(rnd() * n)]));
  const exps = sims.map(mean).sort((a, b) => a - b), dds = sims.map((s) => dd(s).m).sort((a, b) => a - b);
  const down = Math.sqrt(mean(r.map((x) => Math.min(x, 0) ** 2))), ann = Math.sqrt(n / years);
  const base = dd(r), cagr = base.e ** (1 / years) - 1;
  const y = trades.map((t) => (t.r > 0 ? 1 : 0));
  const brier = mean(trades.map((t, i) => (t.p - y[i]) ** 2));
  const logLoss = -mean(trades.map((t, i) => y[i] * Math.log(t.p) + (1 - y[i]) * Math.log(1 - t.p)));
  return {
    n, winRate: wr, winRateCI: [mid - half, mid + half], expectancyR: mean(r), expectancyCI: [exps[25], exps[974]],
    avgWinR: mean(wins), avgLossR: mean(loss), profitFactor: loss.length ? wins.reduce((s, x) => s + x, 0) / Math.abs(loss.reduce((s, x) => s + x, 0)) || 0 : null,
    sharpe: sd(r) ? (mean(r) / sd(r)) * ann : 0, sortino: down ? (mean(r) / down) * ann : 0, maxDD: base.m, mcDD95: dds[949], calmar: base.m ? cagr / base.m : null,
    brier, brierBaseline: 0.25, logLoss,
  };
}
