/**
 * Uji historis walk-forward untuk komponen grafik pada mesin Sinyal & Trade Plan (gaya swing, hanya posisi beli).
 * Faktor fundamental, arus dana, dan derivatif tidak punya riwayat harian yang bisa diuji, jadi tidak ikut.
 * Aturan agar jujur: setiap rencana dihitung hanya dari data sampai hari itu (tanpa mengintip), masuk di open hari berikutnya,
 * stop dianggap kena lebih dulu bila stop dan target tersentuh di candle yang sama, biaya 0,5% per transaksi pulang pergi,
 * satu posisi pada satu waktu, dan hasil dipisah menjadi data latih (60% awal) dan data uji terpisah (40% akhir).
 */
import { buildPlan, type Bar, type Rounder } from "./engine";

export interface Trade { entryT: number; exitT: number; retPct: number; exit: "stop" | "target" | "waktu"; riskPct: number }
export interface SetStats { n: number; hitPct: number | null; avgPct: number | null; profitFactor: number | null; baselinePct: number | null; edgePct: number | null; /** galat baku rata-rata hasil (poin %), dikelompokkan per pekan masuk karena transaksi lintas saham pada pekan yang sama berkorelasi */ sePct: number | null; /** jumlah pekan masuk berbeda */ weeks: number }
export interface BacktestOpts { round?: Rounder; fee?: number; maxHold?: number; step?: number; warmup?: number }

/** Simulasi satu aset. Mengembalikan transaksi dan rata-rata hasil 'masuk acak' tiap hari (pembanding) untuk periode yang sama. */
export function walkForward(bars: Bar[], o: BacktestOpts = {}): { trades: Trade[]; baseline: { t: number; ret: number }[] } {
  const fee = o.fee ?? 0.005, maxHold = o.maxHold ?? 20, step = o.step ?? 3, warm = o.warmup ?? 200;
  const trades: Trade[] = [];
  const baseline: { t: number; ret: number }[] = [];
  for (let i = warm; i + 1 < bars.length; i++) {
    // pembanding: beli di open besok, jual di close hari ke-maxHold, tanpa sinyal apa pun
    const j = Math.min(i + maxHold, bars.length - 1);
    if (j > i + 1) baseline.push({ t: bars[i + 1].t, ret: bars[j].c / bars[i + 1].o - 1 - fee });
  }
  let free = warm; // indeks pertama yang boleh membuka posisi baru
  for (let i = warm; i + 2 < bars.length; i += step) {
    if (i < free) continue;
    const plan = buildPlan(bars.slice(0, i + 1), { canShort: false, round: o.round });
    if (!plan || (plan.signal.id !== "beli" && plan.signal.id !== "beli-kecil")) continue;
    const L = plan.plans.swing;
    if (L.dir !== "long" || !L.ready) continue;
    const entry = bars[i + 1].o;
    if (!(entry > L.stop)) continue;
    let exitPx = bars[Math.min(i + 1 + maxHold, bars.length - 1)].c, why: Trade["exit"] = "waktu", k = i + 1;
    for (k = i + 1; k <= Math.min(i + maxHold, bars.length - 1); k++) {
      const b = bars[k];
      if (b.l <= L.stop) { exitPx = Math.min(b.o, L.stop); why = "stop"; break; }
      if (b.h >= L.t1) { exitPx = Math.max(b.o, L.t1); why = "target"; break; }
      if (k === Math.min(i + maxHold, bars.length - 1)) exitPx = b.c;
    }
    trades.push({ entryT: bars[i + 1].t, exitT: bars[Math.min(k, bars.length - 1)].t, retPct: (exitPx / entry - 1 - fee) * 100, exit: why, riskPct: ((entry - L.stop) / entry) * 100 });
    free = k + 1;
  }
  return { trades, baseline };
}

export function statsOf(trades: Trade[], baseline: { t: number; ret: number }[]): SetStats {
  const n = trades.length;
  const bl = baseline.length ? (baseline.reduce((s, x) => s + x.ret, 0) / baseline.length) * 100 : null;
  if (!n) return { n: 0, hitPct: null, avgPct: null, profitFactor: null, baselinePct: bl, edgePct: null, sePct: null, weeks: 0 };
  const avg = trades.reduce((s, x) => s + x.retPct, 0) / n;
  // Galat baku berkelompok (cluster-robust): jumlah selisih terhadap rata-rata dijumlahkan per pekan masuk, lalu dikuadratkan.
  // Transaksi di pekan yang sama (banyak saham sekaligus) bergerak bersama, jadi bukan pengamatan bebas.
  const wk = new Map<number, number>();
  for (const x of trades) { const g = Math.floor(x.entryT / (7 * 86400)); wk.set(g, (wk.get(g) ?? 0) + (x.retPct - avg)); }
  const G = wk.size;
  const naive = n > 1 ? Math.sqrt(trades.reduce((s, x) => s + (x.retPct - avg) ** 2, 0) / (n - 1)) / Math.sqrt(n) : null;
  // Dengan kurang dari 2 pekan, galat berkelompok tidak terdefinisi: pakai galat biasa (vonis tetap ditahan oleh syarat minimal pekan).
  const se = G > 1 ? (Math.sqrt([...wk.values()].reduce((s, v) => s + v * v, 0)) / n) * Math.sqrt(G / (G - 1)) : naive;
  const gain = trades.filter((x) => x.retPct > 0).reduce((s, x) => s + x.retPct, 0);
  const loss = -trades.filter((x) => x.retPct < 0).reduce((s, x) => s + x.retPct, 0);
  return { n, hitPct: (trades.filter((x) => x.retPct > 0).length / n) * 100, avgPct: avg, profitFactor: loss > 0 ? gain / loss : null, baselinePct: bl, edgePct: bl == null ? null : avg - bl, sePct: se, weeks: G };
}

/** Ambang bukti: selisih harus lebih dari 1,96 galat baku (sekitar 95% dua arah), dan transaksi harus tersebar di cukup pekan. */
export const Z_PROOF = 1.96;
export const MIN_WEEKS = 8;
export type Verdict = "terbukti" | "belum-terbukti" | "data-kurang";
export interface BacktestSummary {
  assets: number; split: number; train: SetStats; test: SetStats; verdict: Verdict; headline: string;
}

/** Gabungkan banyak aset: potong waktu di persentil 60 dari seluruh tanggal masuk, lalu nilai data uji terpisah. */
export function summarize(runs: { trades: Trade[]; baseline: { t: number; ret: number }[] }[]): BacktestSummary {
  const times = runs.flatMap((r) => r.baseline.map((b) => b.t)).sort((a, b) => a - b);
  const split = times.length ? times[Math.floor(times.length * 0.6)] : 0;
  const tr = runs.flatMap((r) => r.trades), bl = runs.flatMap((r) => r.baseline);
  const train = statsOf(tr.filter((t) => t.entryT < split), bl.filter((b) => b.t < split));
  const test = statsOf(tr.filter((t) => t.entryT >= split), bl.filter((b) => b.t >= split));
  let verdict: Verdict, headline: string;
  if (test.n < 30) { verdict = "data-kurang"; headline = `Baru ${test.n} transaksi pada data uji terpisah, belum cukup untuk menyimpulkan (minimal 30).`; }
  else if (test.weeks < MIN_WEEKS) { verdict = "data-kurang"; headline = `Transaksi pada data uji hanya tersebar di ${test.weeks} pekan (minimal ${MIN_WEEKS}); transaksi di pekan yang sama bergerak bersama sehingga belum cukup untuk menyimpulkan.`; }
  else if ((test.edgePct ?? -1) > Z_PROOF * (test.sePct ?? Infinity) && (test.avgPct ?? -1) > 0 && (test.profitFactor ?? 0) >= 1.2 && (train.edgePct ?? -1) > 0) {
    verdict = "terbukti"; headline = "Pada data uji terpisah, sinyal beli dari grafik menghasilkan rata-rata lebih baik daripada masuk tanpa sinyal, setelah biaya, dengan selisih melebihi 1,96 kali ketidakpastian statistiknya.";
  } else { verdict = "belum-terbukti"; headline = "Pada data uji terpisah, sinyal beli dari grafik belum terbukti mengalahkan masuk tanpa sinyal setelah biaya. Gunakan sebagai bahan pertimbangan, bukan alasan tunggal."; }
  return { assets: runs.length, split, train, test, verdict, headline };
}
