/**
 * Win Rate Lab: mengukur win rate NYATA dari setup teknikal dengan aturan tetap (tidak dioptimasi),
 * dikumpulkan lintas banyak saham, dipisah dalam-sampel / luar-sampel, dengan batas bawah Wilson,
 * ekspektasi bersih biaya, dan risiko kebangkrutan. Tidak ada klaim "pasti menang".
 */
import type { Panel } from "./factorLab";

export interface Setup { id: string; name: string; rule: string }
export const SETUPS: Setup[] = [
  { id: "oversold", name: "Pantulan jenuh jual", rule: "RSI14 < 30 dan harga di atas SMA200" },
  { id: "breakout", name: "Tembus 55 hari", rule: "Harga tertinggi 55 hari dengan volume > 1,5× rata-rata 20 hari" },
  { id: "pullback", name: "Koreksi dalam tren naik", rule: "SMA50 > SMA200, harga di atas SMA200, RSI14 < 40" },
  { id: "momentum", name: "Momentum 6 bulan", rule: "Naik > 25% dalam 126 hari, harga di atas SMA50 dan SMA200" },
  { id: "cross", name: "Golden cross 20/50", rule: "SMA20 memotong ke atas SMA50 dan harga di atas SMA200" },
];
export interface WrCfg { hold: number; stop: number; cost: number; oosFraction: number; minTrades: number }
export const WR_CFG: WrCfg = { hold: 10, stop: 0.07, cost: 0.005, oosFraction: 0.4, minTrades: 40 };
export interface Trade { k: number; i: number; ret: number }
export interface Stats { n: number; win: number; winRate: number; wilsonLo: number; wilsonHi: number; avgWin: number; avgLoss: number; breakEven: number; expectancy: number; profitFactor: number | null; maxLossStreak: number; tStat: number | null }
export interface SetupResult { id: string; name: string; rule: string; all: Stats; ins: Stats; oos: Stats; /** pembanding: masuk di hari mana pun (tanpa sinyal) dengan aturan keluar sama, periode uji sama */ base: Stats; /** ekspektasi setup dikurangi pembanding = keunggulan sebenarnya di atas tren pasar */ excess: number; /** jumlah gugus waktu independen pada uji bootstrap */ clusters: number; pBoot: number | null; verdict: "edge terbukti" | "indikasi lemah" | "tidak ada edge" | "sampel kurang"; reason: string; ruin: { risk: number; pDD20: number; pDD30: number; medianEnd: number } | null; triggersNow: string[] }
const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const sd = (a: number[]) => { if (a.length < 2) return NaN; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };

/** Interval Wilson 95%: dasar menilai "menang 5 dari 5" tidak berarti 100%. */
export function wilson(win: number, n: number, z = 1.96): { lo: number; hi: number } {
  if (n <= 0) return { lo: 0, hi: 1 };
  const p = win / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n), h = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return { lo: Math.max(0, (c - h) / d), hi: Math.min(1, (c + h) / d) };
}
export function stats(r: number[]): Stats {
  const n = r.length, w = r.filter((x) => x > 0), l = r.filter((x) => x <= 0);
  const wr = n ? w.length / n : NaN, aw = w.length ? mean(w) : 0, al = l.length ? -mean(l) : 0;
  const wl = wilson(w.length, n); let streak = 0, cur = 0; for (const x of r) { if (x <= 0) { cur++; streak = Math.max(streak, cur); } else cur = 0; }
  const s = sd(r);
  return { n, win: w.length, winRate: wr, wilsonLo: wl.lo, wilsonHi: wl.hi, avgWin: aw, avgLoss: al, breakEven: aw + al > 0 ? al / (aw + al) : NaN, expectancy: mean(r), profitFactor: al > 0 && w.length ? (aw * w.length) / (al * l.length) : null, maxLossStreak: streak, tStat: n > 2 && s > 0 ? (mean(r) / s) * Math.sqrt(n) : null };
}
function sma(a: number[], n: number, i: number) { if (i < n - 1) return NaN; let s = 0; for (let j = i - n + 1; j <= i; j++) s += a[j]; return s / n; }
function rsi(a: number[], i: number, n = 14) { if (i < n) return NaN; let g = 0, l = 0; for (let j = i - n + 1; j <= i; j++) { const d = a[j] - a[j - 1]; if (d > 0) g += d; else l -= d; } return l === 0 ? 100 : 100 - 100 / (1 + g / l); }
export function trigger(id: string, c: number[], v: number[], i: number): boolean {
  if (i < 210) return false; const s200 = sma(c, 200, i);
  if (id === "oversold") return rsi(c, i) < 30 && c[i] > s200;
  if (id === "breakout") { let hi = -Infinity; for (let j = i - 55; j < i; j++) hi = Math.max(hi, c[j]); return c[i] > hi && v[i] > 1.5 * sma(v, 20, i - 1); }
  if (id === "pullback") return sma(c, 50, i) > s200 && c[i] > s200 && rsi(c, i) < 40;
  if (id === "base") return true;
  if (id === "momentum") return c[i - 126] > 0 && c[i] / c[i - 126] - 1 > 0.25 && c[i] > sma(c, 50, i) && c[i] > s200;
  if (id === "cross") return sma(c, 20, i) > sma(c, 50, i) && sma(c, 20, i - 1) <= sma(c, 50, i - 1) && c[i] > s200;
  return false;
}
/** Satu transaksi: sinyal dihitung dari penutupan hari i, masuk di penutupan hari berikutnya (i+1, tanpa memakai harga yang belum diketahui saat sinyal terbentuk), keluar setelah `hold` hari atau saat penutupan menyentuh stop. Tidak tumpang tindih per saham. Biaya dikurangkan. */
export function runSetup(P: Panel, id: string, cfg: WrCfg = WR_CFG): Trade[] {
  const out: Trade[] = [];
  for (let k = 0; k < P.codes.length; k++) {
    const c = P.adj[k], v = P.vol[k]; let i = 210;
    while (i + 1 + cfg.hold < c.length) {
      if (Number.isFinite(c[i]) && Number.isFinite(c[i + 1]) && trigger(id, c, v, i)) {
        const e = i + 1;
        let exit = e + cfg.hold; for (let j = e + 1; j <= e + cfg.hold; j++) if (c[j] / c[e] - 1 <= -cfg.stop) { exit = j; break; }
        const r = c[exit] / c[e] - 1 - cfg.cost; if (Number.isFinite(r)) out.push({ k, i, ret: r }); i = exit + 1;
      } else i++;
    }
  }
  return out;
}
function rng(seed: number) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
/** Simulasi: 100 transaksi berturut dari hasil luar-sampel, tiap transaksi mempertaruhkan `risk` modal pada stop (ret/stop). */
export function ruin(rets: number[], risk: number, stop: number, paths = 2000, seed = 11) {
  if (rets.length < 20) return null; const r = rng(seed); let d20 = 0, d30 = 0; const ends: number[] = [];
  for (let p = 0; p < paths; p++) { let eq = 1, pk = 1, mdd = 0; for (let t = 0; t < 100; t++) { const x = rets[Math.floor(r() * rets.length)]; eq *= 1 + Math.max(-1, (x / stop) * risk); pk = Math.max(pk, eq); mdd = Math.max(mdd, 1 - eq / pk); } if (mdd >= 0.2) d20++; if (mdd >= 0.3) d30++; ends.push(eq); }
  ends.sort((a, b) => a - b); return { risk, pDD20: d20 / paths, pDD30: d30 / paths, medianEnd: ends[Math.floor(paths / 2)] };
}
export function runWinRateLab(P: Panel, cfg: WrCfg = WR_CFG, risk = 0.01): { asOf: number; cfg: WrCfg; stocks: number; results: SetupResult[]; honesty: string[] } {
  const n = P.dates.length; const split = Math.floor(n * (1 - cfg.oosFraction)); const tests = SETUPS.length;
  const baseT = runSetup(P, "base", cfg);
  const results: SetupResult[] = SETUPS.map((s) => {
    const T = runSetup(P, s.id, cfg); const ins = stats(T.filter((t) => t.i < split).map((t) => t.ret)), oos = stats(T.filter((t) => t.i >= split).map((t) => t.ret)), all = stats(T.map((t) => t.ret));
    const oT = T.filter((t) => t.i >= split); const o = oT.map((t) => t.ret); let pBoot: number | null = null;
    // Pembanding: masuk tanpa sinyal pada periode uji yang sama. Selisihnya adalah keunggulan di atas tren pasar.
    const base = stats(baseT.filter((t) => t.i >= split).map((t) => t.ret)); const excess = oos.expectancy - base.expectancy;
    // Bootstrap berkelompok: transaksi yang jatuh pada pekan masuk yang sama tidak independen (saham bergerak bersama), jadi yang diacak adalah kelompok waktu, bukan transaksi.
    const groups = new Map<number, number[]>(); for (const t of oT) { const g = Math.floor(t.i / cfg.hold); (groups.get(g) ?? groups.set(g, []).get(g)!).push(t.ret); }
    const G = [...groups.values()]; const clusters = G.length;
    if (o.length >= cfg.minTrades && clusters >= 8) {
      const r = rng(5); const m = mean(o); const B = 2000; let ge = 0;
      for (let b = 0; b < B; b++) { let sum = 0, cnt = 0; for (let q = 0; q < clusters; q++) { const g = G[Math.floor(r() * clusters)]; for (const x of g) { sum += x - m; cnt++; } } if (cnt && sum / cnt >= excess) ge++; }
      pBoot = (ge + 1) / (B + 1);
    }
    const alpha = 0.05 / tests; let verdict: SetupResult["verdict"], reason: string; const pct = (x: number) => `${(x * 100).toFixed(2)}%`;
    if (oos.n < cfg.minTrades || clusters < 8) { verdict = "sampel kurang"; reason = `Hanya ${oos.n} transaksi (${clusters} kelompok waktu) di data uji; butuh ≥ ${cfg.minTrades} transaksi dan ≥ 8 kelompok.`; }
    else if (excess > 0 && oos.expectancy > 0 && pBoot != null && pBoot < alpha && oos.wilsonLo > oos.breakEven) { verdict = "edge terbukti"; reason = `Di data uji untung ${pct(oos.expectancy)} per transaksi, ${pct(excess)} lebih baik daripada masuk sembarang hari (${pct(base.expectancy)}). Lolos uji bootstrap berkelompok (p ${pBoot.toFixed(3)} < ${alpha.toFixed(3)} setelah koreksi ${tests} setup) dan batas bawah win rate di atas titik impas.`; }
    else if (excess > 0 && oos.expectancy > 0 && pBoot != null && pBoot < 0.1) { verdict = "indikasi lemah"; reason = `Untung ${pct(oos.expectancy)} per transaksi, ${pct(excess)} di atas masuk sembarang hari, tetapi belum lolos uji ketat (p ${pBoot.toFixed(3)}).`; }
    else { verdict = "tidak ada edge"; reason = excess > 0 ? `Untung ${pct(oos.expectancy)} per transaksi, tetapi masuk sembarang hari saja menghasilkan ${pct(base.expectancy)}; selisihnya ${pct(excess)} tidak bisa dibedakan dari kebetulan.` : `Hasil ${pct(oos.expectancy)} per transaksi tidak lebih baik daripada masuk sembarang hari (${pct(base.expectancy)}).`; }
    const triggersNow: string[] = []; for (let k = 0; k < P.codes.length; k++) if (trigger(s.id, P.adj[k], P.vol[k], n - 1)) triggersNow.push(P.codes[k]);
    return { ...s, all, ins, oos, base, excess, clusters, pBoot, verdict, reason, ruin: ruin(o, risk, cfg.stop), triggersNow };
  });
  return { asOf: Date.now(), cfg, stocks: P.codes.length, results, honesty: ["Win rate 100% tidak ada. Win rate tinggi pun bisa rugi bila rata-rata rugi lebih besar dari rata-rata untung; yang menentukan adalah ekspektasi per transaksi.", `Aturan dibuat tetap sebelum diuji (tahan ${cfg.hold} hari, stop ${(cfg.stop * 100).toFixed(0)}%, biaya ${(cfg.cost * 100).toFixed(1)}%), tidak dioptimasi agar tidak overfitting.`, "Keunggulan dihitung terhadap pembanding: masuk di hari mana pun dengan aturan keluar yang sama pada periode uji yang sama. Tanpa pembanding, pasar yang sedang naik membuat hampir semua setup tampak untung.", "Signifikansi diuji dengan bootstrap berkelompok per pekan masuk, karena saham sering bergerak bersamaan dan transaksi di pekan yang sama tidak independen. Ini lebih ketat daripada mengacak transaksi satu per satu.", "Setup Momentum 6 bulan ditambahkan dengan aturan yang ditetapkan sebelum melihat hasil apa pun; jumlah setup masuk koreksi banyak uji.", "Universe = 150 emiten terbesar saat ini (bias survivorship, cenderung terlalu optimistis). Stop dihitung pada harga penutupan, gap turun bisa lebih buruk."] };
}
/** Kalkulator ukuran posisi: lot dari modal, risiko per transaksi, harga masuk, dan stop. */
export function positionSize(capital: number, riskPct: number, entry: number, stop: number, feeRoundTrip = 0.005) {
  if (!(capital > 0 && riskPct > 0 && entry > 0 && stop > 0 && stop < entry)) return null;
  const riskPerShare = entry - stop + entry * feeRoundTrip; const shares = (capital * riskPct) / riskPerShare; const lots = Math.floor(shares / 100);
  const cost = lots * 100 * entry; return { lots, cost, riskRp: lots * 100 * riskPerShare, riskPctReal: (lots * 100 * riskPerShare) / capital, exposure: cost / capital };
}
/** Win rate impas untuk rasio untung:rugi tertentu, dan peluang bertahan: dasar memahami bahwa win rate saja tidak cukup. */
export const breakEvenWinRate = (reward: number, risk: number) => (reward + risk > 0 ? risk / (reward + risk) : NaN);


/** Sinyal hari ini per setup (murah: hanya hari terakhir). Dipisah dari backtest sejarah yang dibekukan. */
export function liveSignals(P: Panel, cfg: WrCfg = WR_CFG): Record<string, string[]> {
  void cfg; const n = P.dates.length; const out: Record<string, string[]> = {};
  for (const s of SETUPS) { out[s.id] = []; for (let k = 0; k < P.codes.length; k++) if (trigger(s.id, P.adj[k], P.vol[k], n - 1)) out[s.id].push(P.codes[k]); }
  return out;
}
