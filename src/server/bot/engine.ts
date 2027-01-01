/**
 * Mesin bot mode PAPER. Murni (tanpa I/O): backtest dan latihan memakai fungsi yang SAMA.
 * Keputusan pada penutupan bar t hanya memakai data sampai t. Tidak ada order sungguhan di modul ini.
 */
export interface Bar { t: number; o: number; h: number; l: number; c: number }
export interface Config {
  startEquity: number;
  lookbacks: number[];      // bar harian
  atrWindow: number;
  stopAtr: number;
  riskPerTrade: number;     // bagian ekuitas yang hilang bila stop kena (tanpa lompatan harga)
  maxPosition: number;      // nilai posisi per koin / ekuitas
  maxGross: number;         // total nilai posisi / ekuitas (1 = tanpa leverage)
  targetVol: number;        // setahun
  dailyLossLimit: number;
  maxDrawdown: number;
  feeRate: number;          // per sisi: biaya + pajak
  slippage: number;         // per sisi
  fundingPerDay: number;    // asumsi biaya menahan posisi futures (selalu dibebankan)
}
export const DEFAULT_CONFIG: Config = {
  startEquity: 10_000, lookbacks: [7, 21, 84], atrWindow: 14, stopAtr: 2, riskPerTrade: 0.01,
  maxPosition: 0.5, maxGross: 1, targetVol: 0.2, dailyLossLimit: 0.03, maxDrawdown: 0.15,
  feeRate: 0.0025, slippage: 0.0005, fundingPerDay: 0.0003,
};
export interface Position { qty: number; entry: number; stop: number; mark: number; openedAt: number }
export interface State {
  cash: number; equity: number; peak: number; killed: string | null; lastT: number;
  positions: Record<string, Position>;
}
export interface Fill { t: number; coin: string; side: "buy" | "sell"; qty: number; price: number; fee: number; reason: string; pnl?: number }

export const initialState = (c: Config): State => ({ cash: c.startEquity, equity: c.startEquity, peak: c.startEquity, killed: null, lastT: 0, positions: {} });
export const warmup = (c: Config) => Math.max(...c.lookbacks, c.atrWindow, 30) + 1;

/** +1 bila semua jangka naik, -1 bila semua turun, selain itu 0. `score` = jumlah arah. */
export function signal(closes: number[], lookbacks: number[]) {
  const last = closes[closes.length - 1];
  const score = lookbacks.reduce((s, L) => s + Math.sign(last - closes[closes.length - 1 - L]), 0);
  return { score, dir: Math.abs(score) === lookbacks.length ? Math.sign(score) : 0 };
}
export function atr(bars: Bar[], w: number) {
  let s = 0;
  for (let i = bars.length - w; i < bars.length; i++) {
    const b = bars[i], pc = bars[i - 1].c;
    s += Math.max(b.h - b.l, Math.abs(b.h - pc), Math.abs(b.l - pc));
  }
  return s / w;
}
export function annualVol(closes: number[], w = 30) {
  const r = closes.slice(-w - 1).map((v, i, a) => (i ? Math.log(v / a[i - 1]) : 0)).slice(1);
  const m = r.reduce((a, b) => a + b, 0) / r.length;
  return Math.sqrt((r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1)) * 365);
}

const markAll = (s: State) => (s.equity = s.cash + Object.values(s.positions).reduce((a, p) => a + p.qty * (p.mark - p.entry), 0));
const gross = (s: State) => Object.values(s.positions).reduce((a, p) => a + Math.abs(p.qty) * p.mark, 0);

/** Tutup posisi pada harga acuan (kena slippage yang merugikan). */
function close(s: State, c: Config, coin: string, ref: number, t: number, reason: string): Fill {
  const p = s.positions[coin];
  const price = ref * (1 - Math.sign(p.qty) * c.slippage);
  const fee = Math.abs(p.qty) * price * c.feeRate;
  const pnl = p.qty * (price - p.entry) - fee;
  s.cash += pnl;
  delete s.positions[coin];
  return { t, coin, side: p.qty > 0 ? "sell" : "buy", qty: Math.abs(p.qty), price, fee, reason, pnl };
}

/**
 * Proses satu bar tutup untuk semua koin. `history[coin]` = bar sampai dan termasuk t.
 * `halt` = tombol darurat manual.
 */
export function step(prev: State, history: Record<string, Bar[]>, c: Config, t: number, halt = false): { state: State; fills: Fill[] } {
  if (t <= prev.lastT) return { state: prev, fills: [] }; // idempoten: bar yang sama tidak diproses dua kali
  const s: State = structuredClone(prev);
  const fills: Fill[] = [];
  const startEquity = s.equity;
  const coins = Object.keys(history).sort().filter((k) => history[k].length >= warmup(c) && history[k][history[k].length - 1].t === t);

  // 1) stop loss dan biaya menahan
  for (const coin of coins) {
    const p = s.positions[coin];
    if (!p) continue;
    const b = history[coin][history[coin].length - 1];
    const long = p.qty > 0;
    s.cash -= Math.abs(p.qty) * b.o * c.fundingPerDay;
    if (long ? b.l <= p.stop : b.h >= p.stop) {
      const ref = long ? Math.min(b.o, p.stop) : Math.max(b.o, p.stop); // harga melompat: isi di harga buka
      fills.push(close(s, c, coin, ref, t, "stop loss"));
    } else p.mark = b.c;
  }
  markAll(s);
  s.peak = Math.max(s.peak, s.equity);

  // 2) rem keras: tidak bisa dilewati sinyal
  if (!s.killed && s.equity <= s.peak * (1 - c.maxDrawdown)) s.killed = `turun ${(c.maxDrawdown * 100).toFixed(0)}% dari puncak`;
  if (s.killed || halt) {
    for (const coin of Object.keys(s.positions)) fills.push(close(s, c, coin, s.positions[coin].mark, t, s.killed ?? "tombol darurat"));
    markAll(s);
    s.lastT = t;
    return { state: s, fills };
  }

  // 3) keluar bila tren tidak lagi searah
  for (const coin of coins) {
    const p = s.positions[coin];
    if (!p) continue;
    const { score } = signal(history[coin].map((b) => b.c), c.lookbacks);
    if (Math.sign(score) !== Math.sign(p.qty)) fills.push(close(s, c, coin, p.mark, t, "tren berbalik"));
  }
  markAll(s);

  // 4) masuk
  if (s.equity > startEquity * (1 - c.dailyLossLimit)) {
    const stopped = new Set(fills.map((f) => f.coin)); // tidak masuk lagi di bar yang sama
    for (const coin of coins) {
      if (s.positions[coin] || stopped.has(coin)) continue;
      const bars = history[coin], closes = bars.map((b) => b.c);
      const { dir } = signal(closes, c.lookbacks);
      if (!dir) continue;
      const px = closes[closes.length - 1] * (1 + dir * c.slippage);
      const dist = c.stopAtr * atr(bars, c.atrWindow);
      if (!(dist > 0) || dist >= px) continue;
      const vol = annualVol(closes);
      const value = Math.min(
        (s.equity * c.riskPerTrade * px) / dist,
        s.equity * c.maxPosition * Math.min(1, vol > 0 ? c.targetVol / vol : 1),
        s.equity * c.maxGross - gross(s),
      );
      if (!(value > s.equity * 0.01)) continue;
      const qty = (dir * value) / px, fee = value * c.feeRate;
      s.cash -= fee;
      s.positions[coin] = { qty, entry: px, stop: px - dir * dist, mark: closes[closes.length - 1], openedAt: t };
      fills.push({ t, coin, side: dir > 0 ? "buy" : "sell", qty: Math.abs(qty), price: px, fee, reason: dir > 0 ? "buka long" : "buka short" });
      markAll(s);
    }
  }
  s.lastT = t;
  return { state: s, fills };
}

/** Tombol darurat di luar jadwal: tutup semua pada harga terakhir yang diketahui, tanpa menunggu bar baru. */
export function closeAll(prev: State, c: Config, t: number, reason: string): { state: State; fills: Fill[] } {
  const s: State = structuredClone(prev);
  const fills = Object.keys(s.positions).map((coin) => close(s, c, coin, s.positions[coin].mark, t, reason));
  markAll(s);
  return { state: s, fills };
}
