/**
 * Bursa Tokocrypto (spot, pasangan USDT). Mengikuti https://www.tokocrypto.com/apidocs/ (dibaca 1 Jan 2027).
 * Tidak ada fungsi tarik dana di sini, dan tidak boleh ditambahkan.
 */
import { createHmac } from "node:crypto";
import type { Broker } from "./engine";
import type { Fill, Order, State } from "./portfolio";

export interface SymbolRules { symbol: string; stepSize: number; minQty: number; tickSize: number; minNotional: number; maxQty?: number }
export interface OrderInfo { status: number; qty: number; quote: number; orderId?: string }
export type Http = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<{ status: number; json: () => Promise<unknown> }>;

const DONE = new Set([2, 3, 5, 6]); // terisi, batal, ditolak, kedaluwarsa
/** Bursa menjawab dan menolak: order pasti tidak masuk. Galat lain (putus, 5xx) berarti statusnya tidak diketahui. */
export class Rejected extends Error {
  status: number;
  constructor(message: string, status = 200) { super(message); this.status = status; }
}
export const floorStep = (v: number, step: number) => (step > 0 ? Number((Math.floor(v / step + 1e-9) * step).toFixed(8)) : Number(v.toFixed(8)));

export class TokoClient {
  key: string; secret: string; http: Http; base: string;
  constructor(key: string, secret: string, http: Http = fetch as unknown as Http, base = "https://www.tokocrypto.com") {
    this.key = key; this.secret = secret; this.http = http; this.base = base;
  }
  async call<T>(method: "GET" | "POST", path: string, params: Record<string, string | number> = {}, signed = true): Promise<T> {
    const q = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
    if (signed) {
      q.set("recvWindow", "10000");
      q.set("timestamp", String(Date.now()));
      q.set("signature", createHmac("sha256", this.secret).update(q.toString()).digest("hex"));
    }
    const headers: Record<string, string> = signed ? { "X-MBX-APIKEY": this.key } : {};
    const init = method === "GET"
      ? { method, headers, signal: AbortSignal.timeout(15_000) }
      : { method, headers: { ...headers, "content-type": "application/x-www-form-urlencoded" }, body: q.toString(), signal: AbortSignal.timeout(15_000) };
    const res = await this.http(`${this.base}${path}${method === "GET" && q.size ? `?${q}` : ""}`, init);
    const body = (await res.json()) as { code?: number; msg?: string; data?: T };
    // kunci, tanda tangan, dan URL tidak pernah ikut dalam pesan galat
    if (res.status !== 200 || body.code !== 0) {
      const text = `Bursa menolak ${path} (HTTP ${res.status}, kode ${body.code}: ${String(body.msg ?? "").slice(0, 120)})`;
      throw res.status < 500 ? new Rejected(text, res.status) : new Error(text);
    }
    return body.data as T;
  }

  async account() {
    const d = await this.call<{ canTrade: number; accountAssets: { asset: string; free: string; locked: string }[] }>("GET", "/open/v1/account/spot");
    const bal: Record<string, { free: number; total: number }> = {};
    for (const a of d.accountAssets ?? []) bal[a.asset] = { free: Number(a.free), total: Number(a.free) + Number(a.locked) };
    return { canTrade: Number(d.canTrade) === 1, bal };
  }

  async symbols(): Promise<Record<string, SymbolRules>> {
    const d = await this.call<{ list: { symbol: string; type: number; baseAsset: string; quoteAsset: string; spotTradingEnable?: number; filters: Record<string, string | number>[] }[] }>("GET", "/open/v1/common/symbols", {}, false);
    const out: Record<string, SymbolRules> = {};
    for (const s of d.list) {
      if (s.quoteAsset !== "USDT" || Number(s.type) !== 1) continue;
      const f = (name: string) => s.filters.find((x) => x.filterType === name) ?? {};
      const lot = f("LOT_SIZE"), market = f("MARKET_LOT_SIZE"), price = f("PRICE_FILTER"), notional = f("NOTIONAL"), old = f("MIN_NOTIONAL");
      out[s.baseAsset] = {
        symbol: s.symbol, stepSize: Number(lot.stepSize ?? market.stepSize ?? 0), minQty: Number(lot.minQty ?? 0),
        tickSize: Number(price.tickSize ?? 0), minNotional: Number(notional.minNotional ?? old.minNotional ?? 0),
      };
    }
    return out;
  }

  async place(symbol: string, clientId: string, side: "buy" | "sell", extra: Record<string, string | number>) {
    return this.call<{ orderId: string | number }>("POST", "/open/v1/orders", { symbol, side: side === "buy" ? 0 : 1, clientId, ...extra });
  }
  async order(clientId: string): Promise<OrderInfo> {
    const d = await this.call<{ status: number | string; executedQty: string; executedQuoteQty: string; orderId: string | number }>("GET", "/open/v1/orders/detail", { clientId });
    return { status: Number(d.status), qty: Number(d.executedQty), quote: Number(d.executedQuoteQty), orderId: String(d.orderId) };
  }
  async cancel(clientId: string) { await this.call("POST", "/open/v1/orders/cancel", { clientId }); }
}

export class TokoBroker implements Broker {
  client: TokoClient; rules: Record<string, SymbolRules>; feeRate: number; wait: number; now: () => number;
  constructor(client: TokoClient, rules: Record<string, SymbolRules>, feeRate: number, wait = 1000, now: () => number = Date.now) {
    this.client = client; this.rules = rules; this.feeRate = feeRate; this.wait = wait; this.now = now;
  }
  private id(kind: string, coin: string) { return `aq${kind}${coin}${this.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`.slice(0, 32); }

  /** Tunggu status akhir. null = belum bisa dipastikan. */
  private async settle(clientId: string): Promise<OrderInfo | null> {
    for (let i = 0; i < 8; i++) {
      try {
        const o = await this.client.order(clientId);
        if (DONE.has(o.status)) return o;
      } catch { /* coba lagi */ }
      await new Promise((r) => setTimeout(r, this.wait));
    }
    return null;
  }

  /** true hanya bila bursa menjawab bahwa order itu tidak ada. */
  private missing(clientId: string) {
    return this.client.order(clientId).then(() => false, (e) => e instanceof Rejected && e.status === 200);
  }

  private toFill(o: OrderInfo, coin: string, side: "buy" | "sell", t: number, reason: string): Fill | null {
    if (!(o.qty > 0)) return null;
    const price = o.quote / o.qty;
    // biaya dibebankan sebagai kas; selisih koin akibat potongan biaya dirapikan dari saldo nyata
    return { t, coin, side, qty: o.qty, price, fee: o.quote * this.feeRate, reason };
  }

  /** Batalkan stop di bursa dan laporkan hasil akhirnya. Pemanggil yang menghapus catatannya. */
  private async release(state: State, coin: string): Promise<OrderInfo | null> {
    const so = state.positions[coin]?.stopOrder;
    if (!so) return null;
    try { await this.client.cancel(so.clientId); } catch { /* dicek di bawah */ }
    const o = await this.settle(so.clientId);
    if (o) return o;
    if (await this.missing(so.clientId)) return { status: 3, qty: 0, quote: 0 };
    throw new Error(`Status stop ${coin} tidak jelas`);
  }

  async execute(state: State, order: Order, t: number, save: () => void): Promise<Fill | null> {
    const r = this.rules[order.coin];
    if (!r) return null;
    if (order.side === "sell" && order.opens) return null; // spot: tidak ada short
    if (state.pending) throw new Error("Masih ada order yang belum jelas statusnya");
    let qty = order.qty;
    if (!order.opens) {
      const stopped = await this.release(state, order.coin);
      if (stopped) delete state.positions[order.coin].stopOrder;
      if (stopped && stopped.qty > 0) return this.toFill(stopped, order.coin, "sell", t, "stop di bursa");
      save();
      const { bal } = await this.client.account();
      qty = floorStep(Math.min(qty, bal[order.coin]?.free ?? 0), r.stepSize);
      if (qty < r.minQty || qty * order.price < r.minNotional) {
        if (qty * order.price < r.minNotional) console.log(`[live] sisa ${order.coin} terlalu kecil untuk dijual`);
        return null;
      }
    }
    let value = Number((order.qty * order.price).toFixed(2));
    if (order.opens) {
      const { bal } = await this.client.account();
      value = Math.min(value, Math.floor((bal.USDT?.free ?? 0) * 99) / 100); // jangan memesan melebihi saldo nyata
      if (value < r.minNotional) return null;
    }
    const clientId = this.id(order.side === "buy" ? "b" : "s", order.coin);
    state.pending = { clientId, order, at: this.now() };
    save(); // dicatat SEBELUM dikirim: bila proses mati, order dicek, bukan dikirim ulang
    try {
      await this.client.place(r.symbol, clientId, order.side, order.side === "buy" ? { type: 2, quoteOrderQty: value } : { type: 2, quantity: qty });
    } catch (e) {
      console.log(`[live] kirim order ${order.coin}: ${(e as Error).message}`);
      if (e instanceof Rejected) { state.pending = null; save(); return null; }
      // selain penolakan: bisa jadi tetap sampai, dicek di bawah
    }
    const done = await this.settle(clientId);
    if (!done) { state.killed = "status order tidak jelas, periksa bursa"; save(); return null; }
    const fill = this.toFill(done, order.coin, order.side, t, order.reason);
    if (!fill) { state.pending = null; save(); }
    return fill;
  }

  async protect(state: State, coin: string, save: () => void): Promise<void> {
    const p = state.positions[coin], r = this.rules[coin];
    if (!p || !r || !(p.stop > 0) || p.qty <= 0) return;
    const { bal } = await this.client.account();
    const qty = floorStep(Math.min(p.qty, bal[coin]?.total ?? 0), r.stepSize);
    const stop = floorStep(p.stop, r.tickSize);
    if (p.stopOrder && p.stopOrder.price === stop && p.stopOrder.qty === qty) return;
    const old = await this.release(state, coin);
    if (old && old.qty > 0) return; // stop lama sudah jalan; catatannya dipertahankan untuk sinkron
    if (old) { delete state.positions[coin].stopOrder; save(); }
    if (qty * stop < r.minNotional) return;
    const clientId = this.id("x", coin);
    state.positions[coin].stopOrder = { clientId, qty, price: stop };
    save();
    try {
      await this.client.place(r.symbol, clientId, "sell", { type: 4, quantity: qty, stopPrice: stop, price: floorStep(stop * 0.98, r.tickSize), timeInForce: 1 });
    } catch (e) {
      // putus di tengah jalan: stop mungkin sudah masuk, jadi catatannya dipertahankan kecuali pasti tidak ada
      if (e instanceof Rejected || (await this.missing(clientId))) delete state.positions[coin].stopOrder;
      save();
      console.log(`[live] stop ${coin} ditolak bursa: ${(e as Error).message}. Stop tetap dijaga oleh bot.`);
    }
  }
}
