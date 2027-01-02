/**
 * Siklus bot. Satu alur yang sama untuk uji data lama, latihan (PAPER), dan uang asli: yang berbeda hanya `Broker`.
 */
import type { Config } from "./config";
import { liqPrice } from "./leverage";
import { applyFill, checkBrakes, dailyBlocked, markAll, protectNew, sizeFutures, sizeOrder, trail, trigger, type Fill, type Order, type State } from "./portfolio";
import { decide, type Bar, type Decision, type Market } from "./strategy";

export interface Broker {
  /** Jalankan order. null = tidak ada yang terisi. Wajib aman bila proses mati di tengah jalan. */
  execute(state: State, order: Order, t: number, save: () => void): Promise<Fill | null>;
  /** Pasang atau perbarui stop di bursa (latihan: tidak ada yang perlu dilakukan). */
  protect(state: State, coin: string, save: () => void): Promise<void>;
}

export class PaperBroker implements Broker {
  cfg: Config; stress: number;
  constructor(cfg: Config, stress = 1) { this.cfg = cfg; this.stress = stress; } // stress 2 = biaya dobel, keputusan tetap sama
  async execute(_s: State, o: Order, t: number): Promise<Fill> {
    const slip = this.cfg.slippage * this.stress;
    const price = o.price * (o.side === "buy" ? 1 + slip : 1 - slip);
    return { t, coin: o.coin, side: o.side, qty: o.qty, price, fee: o.qty * price * this.cfg.feeRate * this.stress, reason: o.reason };
  }
  async protect() {}
}

export interface Ctx {
  cfg: Config; broker: Broker; save: () => void; log: (f: Fill) => void;
  /** harga saat ini (latihan dan asli); uji data lama memakai harga penutupan */
  quote?: Record<string, number>;
  /** sumber keputusan lain (pemindai seluruh pasar); bawaan: mesin BTC/ETH */
  signals?: (held: Record<string, number>) => { market: Market; decisions: Decision[] };
}

async function send(s: State, ctx: Ctx, order: Order, t: number): Promise<Fill | null> {
  const raw = await ctx.broker.execute(s, order, t, ctx.save);
  if (!raw) return null;
  const fill = applyFill(s, raw);
  s.pending = null;
  ctx.save(); // saldo disimpan dulu: bila proses mati di sini, transaksinya tidak diulang
  ctx.log(fill);
  return fill;
}

export async function closePosition(s: State, ctx: Ctx, coin: string, price: number, t: number, reason: string, part = 1) {
  const p = s.positions[coin];
  if (!p) return null;
  const f = await send(s, ctx, { coin, side: p.qty > 0 ? "sell" : "buy", qty: Math.abs(p.qty) * part, price, reason, opens: false }, t);
  const rest = s.positions[coin];
  // sisa yang terlalu kecil untuk dijual tidak dianggap posisi lagi
  if (rest && part === 1 && Math.abs(rest.qty) * price < ctx.cfg.minNotional) { delete s.positions[coin]; markAll(s); ctx.save(); }
  else if (rest && !f && !s.pending) await ctx.broker.protect(s, coin, ctx.save); // gagal jual: pasang lagi pengamannya
  return f;
}

export async function closeAll(s: State, ctx: Ctx, t: number, reason: string) {
  for (const coin of Object.keys(s.positions)) await closePosition(s, ctx, coin, s.positions[coin].mark, t, reason);
}

/** Jaga posisi pada rentang harga (latihan dan asli: harga terkini; uji data lama: bar harian). */
export async function guard(s: State, ctx: Ctx, prices: Record<string, { o: number; h: number; l: number; c: number }>, t: number) {
  const day = new Date(t).toISOString().slice(0, 10);
  if (s.dayKey !== day) { s.dayKey = day; s.dayStart = s.equity; } // patokan rugi harian diambil sebelum harga baru dihitung
  for (const coin of Object.keys(s.positions)) {
    const p = s.positions[coin], px = prices[coin];
    if (!p || !px) continue;
    const hit = trigger(p, px.o, px.h, px.l);
    if (hit?.kind === "stop") { await closePosition(s, ctx, coin, hit.price, t, hit.liquidated ? "likuidasi" : p.stop > p.entry === p.qty > 0 ? "trailing stop" : "stop loss"); continue; }
    if (hit?.kind === "target") {
      const f = await closePosition(s, ctx, coin, hit.price, t, "ambil untung separuh", 0.5);
      const rest = s.positions[coin];
      if (rest && !s.pending) {
        rest.partial = true;
        if (f) rest.stop = rest.qty > 0 ? Math.max(rest.stop, rest.entry) : Math.min(rest.stop, rest.entry);
        await ctx.broker.protect(s, coin, ctx.save);
      }
    }
    if (s.positions[coin]) s.positions[coin].mark = px.c;
  }
  markAll(s);
  if (checkBrakes(s, ctx.cfg, day)) await closeAll(s, ctx, t, s.killed!);
  else await rebalance(s, ctx, t);
  ctx.save();
}

/** Porsi satu koin yang membengkak karena harganya naik dikembalikan ke batas. */
export async function rebalance(s: State, ctx: Ctx, t: number) {
  for (const [coin, p] of Object.entries(s.positions)) {
    const value = Math.abs(p.qty) * p.mark, limit = s.equity * ctx.cfg.maxPosition;
    if (value <= limit * 1.2 || value - limit < ctx.cfg.minNotional) continue;
    await closePosition(s, ctx, coin, p.mark, t, "rapikan porsi", (value - limit) / value);
    if (s.positions[coin] && !s.pending) await ctx.broker.protect(s, coin, ctx.save);
  }
}

/** Keputusan sekali sehari sesudah bar tutup. `open` = boleh membuka posisi baru. */
export async function decideCycle(s: State, ctx: Ctx, data: Record<string, Bar[]>, t: number, open: boolean): Promise<{ market: Market; decisions: Decision[] } | null> {
  if (t <= s.lastT) return null; // bar yang sama tidak diproses dua kali
  const held = Object.fromEntries(Object.entries(s.positions).map(([k, p]) => [k, Math.sign(p.qty)]));
  const res = ctx.signals ? ctx.signals(held) : decide(data, t, ctx.cfg, held);
  for (const d of res.decisions) {
    const p = s.positions[d.coin];
    if (!p) continue;
    const now = ctx.quote?.[d.coin] ?? d.price;
    p.mark = now;
    if (d.action === "EXIT") await closePosition(s, ctx, d.coin, now, t, d.why);
    else { trail(p, d.price, d.atr, ctx.cfg); await ctx.broker.protect(s, d.coin, ctx.save); }
  }
  markAll(s);
  if (open && !checkBrakes(s, ctx.cfg, s.dayKey || new Date(t).toISOString().slice(0, 10)) && !dailyBlocked(s, ctx.cfg)) {
    for (const d of res.decisions) {
      if (s.positions[d.coin]) continue;
      const size = ctx.cfg.market === "futures" ? sizeFutures : sizeOrder;
      const order = size(s, ctx.cfg, { ...d, price: ctx.quote?.[d.coin] ?? d.price }, res.market);
      if (!order) continue;
      const fill = await send(s, ctx, order, t);
      if (fill && s.positions[d.coin]) {
        const p = s.positions[d.coin];
        protectNew(p, d.atr, ctx.cfg);
        if (order.leverage) { p.leverage = order.leverage; p.liq = liqPrice(p.qty > 0 ? 1 : -1, p.entry, order.leverage, order.mmr ?? 0.01); }
        await ctx.broker.protect(s, d.coin, ctx.save);
      }
      if (s.killed) break;
    }
  }
  s.lastT = t;
  ctx.save();
  return res;
}
