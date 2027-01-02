/** Buku portofolio: posisi, uang kas, batas risiko, ukuran posisi. Murni (tanpa I/O). */
import { drawdownScale } from "@/server/quant/risk";
import type { Config } from "./config";
import { planTrade } from "./leverage";
import type { Decision, Market } from "./strategy";

export interface StopOrder { clientId: string; qty: number; price: number }
export interface Position {
  qty: number; entry: number; stop: number; target: number; high: number; mark: number;
  partial: boolean; openedAt: number; stopOrder?: StopOrder;
  /** futures: leverage, harga likuidasi, dan perkiraan maintenance margin */
  leverage?: number; liq?: number;
  /** hasil yang sudah dikunci dari posisi ini (penutupan sebagian) */
  realized?: number;
}
export interface Fill { t: number; coin: string; side: "buy" | "sell"; qty: number; price: number; fee: number; reason: string; pnl?: number }
/** atr disimpan pada order pembuka, agar posisi yang dipulihkan tetap mendapat stop */
export interface Order { coin: string; side: "buy" | "sell"; qty: number; price: number; reason: string; opens: boolean; atr?: number; leverage?: number; mmr?: number }
export interface Pending { clientId: string; order: Order; at: number }
export interface State {
  createdAt: number; capital: number; cash: number; equity: number; peak: number;
  dayKey: string; dayStart: number; killed: string | null; lastT: number;
  positions: Record<string, Position>; pending: Pending | null; closed: number;
  /** riwayat saldo [waktu, nilai], satu titik per jam, untuk grafik */
  curve?: [number, number][];
  /** kecepatan yang sedang dipakai, dan titik awal penilaiannya (syarat uang asli dihitung dari sini) */
  tf?: string; tfSince?: number; closedBase?: number; equityBase?: number; universe?: string;
  /** terakhir bot memeriksa akun, total waktu mati, puncak dan penurunan terdalam sejak penilaian dimulai */
  seen?: number; down?: number; high?: number; maxDd?: number;
  /** biaya bursa, hasil terkunci (sudah termasuk biaya tutup), dan funding yang dibayar (negatif = diterima) */
  fees?: number; realized?: number; funding?: number; lastFunding?: number;
}

export const initialState = (capital: number, now: number): State => ({
  createdAt: now, capital, cash: capital, equity: capital, peak: capital,
  dayKey: "", dayStart: capital, killed: null, lastT: 0, positions: {}, pending: null, closed: 0,
});

export const markAll = (s: State) => (s.equity = s.cash + Object.values(s.positions).reduce((a, p) => a + p.qty * p.mark, 0));
export const gross = (s: State) => Object.values(s.positions).reduce((a, p) => a + Math.abs(p.qty) * p.mark, 0);

export function recordEquity(s: State, t: number) {
  const curve = (s.curve ??= [[s.createdAt, s.capital]]);
  const hour = (x: number) => Math.floor(x / 3_600_000);
  if (curve.length > 1 && hour(curve[curve.length - 1][0]) === hour(t)) curve[curve.length - 1] = [t, s.equity];
  else curve.push([t, s.equity]);
  if (curve.length > 2200) curve.splice(0, curve.length - 2200);
}

/** Ganti kecepatan: hitungan latihan untuk syarat uang asli mulai lagi dari nol. */
export function useTimeframe(s: State, tf: string, now: number, universe = "majors") {
  if (s.tf === tf && (s.universe ?? "") === universe) return;
  s.universe = universe; s.seen = now; s.down = 0; s.high = s.equity; s.maxDd = 0;
  s.tf = tf; s.tfSince = now; s.closedBase = s.closed; s.equityBase = s.equity; s.lastT = 0;
}

/** Catat waktu mati (lebih dari 5 menit tidak memeriksa) dan penurunan terdalam. */
export function track(s: State, now: number) {
  if (s.seen && now - s.seen > 5 * 60_000) s.down = (s.down ?? 0) + now - s.seen;
  s.seen = now;
  s.high = Math.max(s.high ?? s.equity, s.equity);
  s.maxDd = Math.max(s.maxDd ?? 0, s.high > 0 ? 1 - s.equity / s.high : 0);
}

/** Catat hasil order. qty pada fill selalu positif; posisi long qty > 0, short qty < 0. */
export function applyFill(s: State, fill: Fill): Fill {
  const signed = fill.side === "buy" ? fill.qty : -fill.qty;
  const p = s.positions[fill.coin];
  s.cash -= signed * fill.price + fill.fee;
  s.fees = (s.fees ?? 0) + fill.fee;
  let out = fill;
  if (!p) {
    s.positions[fill.coin] = { qty: signed, entry: fill.price, stop: 0, target: 0, high: fill.price, mark: fill.price, partial: false, openedAt: fill.t };
  } else if (Math.sign(p.qty) !== Math.sign(signed)) {
    const closedQty = Math.min(Math.abs(p.qty), fill.qty);
    out = { ...fill, pnl: Math.sign(p.qty) * closedQty * (fill.price - p.entry) - fill.fee };
    p.qty += signed;
    p.realized = (p.realized ?? 0) + out.pnl!;
    s.realized = (s.realized ?? 0) + out.pnl!;
    if (Math.abs(p.qty) * fill.price < 1e-6) { delete s.positions[fill.coin]; s.closed += 1; } // dihitung satu kali per posisi selesai
    else p.mark = fill.price;
  } else {
    p.entry = (p.entry * Math.abs(p.qty) + fill.price * fill.qty) / (Math.abs(p.qty) + fill.qty);
    p.qty += signed;
  }
  markAll(s);
  return out;
}

/** Pasang stop dan target awal pada posisi baru. */
export function protectNew(p: Position, atr: number, cfg: Config) {
  const dir = Math.sign(p.qty), dist = cfg.stopAtr * atr;
  p.stop = p.entry - dir * dist;
  p.target = p.entry + dir * cfg.takeProfitR * dist;
}

/** Stop mengikuti harga; hanya boleh bergerak ke arah yang melindungi keuntungan. */
export function trail(p: Position, close: number, atr: number, cfg: Config) {
  const long = p.qty > 0;
  p.high = long ? Math.max(p.high, close) : Math.min(p.high, close);
  const next = long ? p.high - cfg.trailAtr * atr : p.high + cfg.trailAtr * atr;
  p.stop = long ? Math.max(p.stop, next) : Math.min(p.stop, next);
}

export type Trigger = { kind: "stop" | "target"; price: number; liquidated?: boolean } | null;
/** Apakah harga pada rentang ini menyentuh stop atau target. Bila keduanya, stop dianggap lebih dulu. */
export function trigger(p: Position, open: number, high: number, low: number): Trigger {
  const long = p.qty > 0;
  // harga melompat melewati titik likuidasi: margin posisi itu habis, stop tidak sempat terisi
  if (p.liq && p.liq > 0 && (long ? open <= p.liq : open >= p.liq)) return { kind: "stop", price: p.liq, liquidated: true };
  if (long ? low <= p.stop : high >= p.stop) return { kind: "stop", price: long ? Math.min(open, p.stop) : Math.max(open, p.stop) };
  if (!p.partial && p.target > 0 && (long ? high >= p.target : low <= p.target)) return { kind: "target", price: long ? Math.max(open, p.target) : Math.min(open, p.target) };
  return null;
}

const FUNDING_EVERY = 8 * 3_600_000;
/** Funding futures tiap 8 jam. rates = tarif per periode; positif = long membayar short. Tanpa tarif dianggap biaya di kedua arah. */
export function applyFunding(s: State, rates: Record<string, number>, now: number, assumed = 0.0001): number {
  const period = Math.floor(now / FUNDING_EVERY);
  if (s.lastFunding === undefined) { s.lastFunding = period; return 0; }
  if (period <= s.lastFunding) return 0;
  const times = Math.min(period - s.lastFunding, 90);
  let paid = 0;
  for (const [coin, p] of Object.entries(s.positions)) {
    const value = p.qty * p.mark;
    paid += times * (coin in rates ? value * rates[coin] : Math.abs(value) * assumed);
  }
  s.lastFunding = period;
  s.cash -= paid;
  s.funding = (s.funding ?? 0) + paid;
  markAll(s);
  return paid;
}

export function dailyBlocked(s: State, cfg: Config) { return s.equity <= s.dayStart * (1 - cfg.dailyLossLimit); }

/** Perbarui puncak dan rem keras. Mengembalikan alasan bila bot harus berhenti. */
export function checkBrakes(s: State, cfg: Config, dayKey: string): string | null {
  if (s.dayKey !== dayKey) { s.dayKey = dayKey; s.dayStart = s.equity; }
  s.peak = Math.max(s.peak, s.equity);
  if (!s.killed && s.equity <= s.peak * (1 - cfg.maxDrawdown)) s.killed = `turun ${(cfg.maxDrawdown * 100).toFixed(0)}% dari puncak`;
  return s.killed;
}

/** Korelasi BTC/ETH dan koin besar lain, dipakai hati-hati (tinggi). */
const CORRELATION = 0.8;
/** koin kecil: maintenance margin diperkirakan lebih tinggi */
const ALT_TIERS = [{ cap: Infinity, mmr: 0.025, maxLev: 10 }];
/** Ukuran order futures: risiko dulu, lalu leverage sekecil mungkin yang aman. */
export function sizeFutures(s: State, cfg: Config, d: Decision, market: Market): Order | null {
  if (d.action !== "LONG" && d.action !== "SHORT") return null;
  if (s.positions[d.coin] || Object.keys(s.positions).length >= cfg.maxPositions) return null;
  const dist = cfg.stopAtr * d.atr;
  if (!(dist > 0) || (cfg.takeProfitR * dist) / d.price < 8 * (cfg.feeRate + cfg.slippage)) return null;
  const drawdown = s.peak > 0 ? 1 - s.equity / s.peak : 0;
  const plan = planTrade({
    side: d.action === "LONG" ? 1 : -1, price: d.price, stopDist: dist, equity: cfg.compounding ? s.equity : Math.min(s.equity, s.capital),
    riskPerTrade: cfg.riskPerTrade, riskScale: drawdownScale(drawdown) * market.scale, maxPosition: cfg.maxPosition, maxLeverage: cfg.maxLeverage,
    maxGross: cfg.maxGross, maxPortfolioRisk: cfg.maxPortfolioRisk, marginReserve: cfg.marginReserve, liqBuffer: cfg.liqBuffer,
    annualVol: (d.vol ?? 0) * Math.sqrt(cfg.barsPerYear), minNotional: cfg.minNotional, liquidity: d.liq === undefined ? Infinity : d.liq * cfg.maxParticipation,
    tiers: ["BTC", "ETH"].includes(d.coin) ? undefined : ALT_TIERS,
    open: Object.entries(s.positions).map(([coin, p]) => {
      const notional = Math.abs(p.qty) * p.mark;
      // risiko posisi = rugi bila kena stop; stop yang sudah di atas modal tidak menambah risiko
      return { side: p.qty > 0 ? 1 : -1, notional, margin: notional / (p.leverage ?? 1), // korelasi terukur, tidak pernah dianggap lebih rendah dari 0,5 (saat panik semua bergerak bersama)
        risk: Math.max(0, p.qty * (p.mark - p.stop)), rho: Math.min(1, Math.max(0.5, d.corr?.[coin] ?? CORRELATION)) };
    }),
  });
  if (!plan.ok) return null;
  return { coin: d.coin, side: d.action === "LONG" ? "buy" : "sell", qty: plan.qty, price: d.price, reason: d.why, opens: true, atr: d.atr, leverage: plan.leverage, mmr: plan.mmr };
}

/** Ukuran order baru; null bila tidak layak. */
export function sizeOrder(s: State, cfg: Config, d: Decision, market: Market): Order | null {
  if (d.action !== "LONG" && d.action !== "SHORT") return null;
  if (s.positions[d.coin] || Object.keys(s.positions).length >= cfg.maxPositions) return null;
  const dir = d.action === "LONG" ? 1 : -1, dist = cfg.stopAtr * d.atr;
  if (!(dist > 0) || dist >= d.price) return null;
  // peluang harus jauh lebih besar daripada biaya bolak-balik
  if ((cfg.takeProfitR * dist) / d.price < 8 * (cfg.feeRate + cfg.slippage)) return null;
  const base = cfg.compounding ? s.equity : Math.min(s.equity, s.capital);
  const drawdown = s.peak > 0 ? 1 - s.equity / s.peak : 0;
  const risk = base * cfg.riskPerTrade * drawdownScale(drawdown) * market.scale;
  const room = s.equity * (1 - cfg.cashReserve) - gross(s);
  const cashRoom = dir > 0 ? s.cash / (1 + cfg.feeRate + cfg.slippage) - s.equity * cfg.cashReserve : Infinity;
  const liquid = d.liq === undefined ? Infinity : d.liq * cfg.maxParticipation;
  const value = Math.min((risk * d.price) / dist, base * cfg.maxPosition, room, cashRoom, liquid);
  if (!(value >= cfg.minNotional)) return null;
  return { coin: d.coin, side: dir > 0 ? "buy" : "sell", qty: value / d.price, price: d.price, reason: d.why, opens: true, atr: d.atr };
}
