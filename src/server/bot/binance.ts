/**
 * Binance USDⓈ-M Futures, HANYA TESTNET (uang mainan). Alamatnya tetap dan tidak bisa diganti lewat pengaturan:
 * Binance tidak berizin OJK, jadi sambungan uang asli sengaja tidak dibuat.
 * Dokumentasi: https://developers.binance.com/docs/derivatives/usds-margined-futures (dibaca 1 Jan 2027).
 * Tidak ada fungsi tarik atau pindah dana, dan tidak boleh ditambahkan.
 */
import { createHmac } from "node:crypto";
import type { Config } from "./config";
import type { Broker } from "./engine";
import { applyFill, markAll, protectNew, type Fill, type Order, type State } from "./portfolio";
import { floorStep, Rejected, type Http, type SymbolRules } from "./tokocrypto";

export const TESTNET = "https://demo-fapi.binance.com";
const FINAL = new Set(["FILLED", "CANCELED", "EXPIRED", "REJECTED"]);
type Params = Record<string, string | number>;

export class BinanceError extends Rejected {
  code: number;
  constructor(message: string, status: number, code: number) { super(message, status); this.code = code; }
}

/** Bentuk order yang dikirim ke bursa. Dipakai juga oleh catatan SHADOW. */
export const orderRequest = (symbol: string, o: Pick<Order, "side" | "opens">, qty: number, clientId: string): Params => ({
  symbol, side: o.side.toUpperCase(), type: "MARKET", quantity: qty, newClientOrderId: clientId, newOrderRespType: "RESULT", ...(o.opens ? {} : { reduceOnly: "true" }),
});
export const stopRequest = (symbol: string, positionQty: number, qty: number, trigger: number, clientId: string): Params => ({
  algoType: "CONDITIONAL", symbol, side: positionQty > 0 ? "SELL" : "BUY", type: "STOP_MARKET", quantity: qty,
  triggerPrice: trigger, workingType: "MARK_PRICE", reduceOnly: "true", clientAlgoId: clientId,
});

export class BinanceClient {
  key: string; secret: string; http: Http; now: () => number;
  constructor(key: string, secret: string, http: Http = fetch as unknown as Http, now: () => number = Date.now) {
    this.key = key; this.secret = secret; this.http = http; this.now = now;
  }
  async call<T>(method: "GET" | "POST" | "DELETE", path: string, params: Params = {}, signed = true): Promise<T> {
    const q = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
    if (signed) {
      q.set("recvWindow", "10000");
      q.set("timestamp", String(this.now()));
      q.set("signature", createHmac("sha256", this.secret).update(q.toString()).digest("hex"));
    }
    const headers: Record<string, string> = signed ? { "X-MBX-APIKEY": this.key } : {};
    const post = method === "POST";
    if (post) headers["content-type"] = "application/x-www-form-urlencoded";
    const res = await this.http(`${TESTNET}${path}${!post && q.size ? `?${q}` : ""}`, { method, headers, ...(post ? { body: q.toString() } : {}), signal: AbortSignal.timeout(15_000) });
    const body = (await res.json()) as T & { code?: number; msg?: string };
    if (res.status !== 200) {
      const code = Number(body?.code) || 0;
      const text = `Testnet menolak ${path} (HTTP ${res.status}, kode ${code}: ${String(body?.msg ?? "").slice(0, 120)})`;
      // 408/5xx dan -1006/-1007: bisa jadi order sudah masuk
      if (res.status >= 500 || res.status === 408 || code === -1006 || code === -1007) throw new Error(text);
      throw new BinanceError(text, res.status, code);
    }
    return body;
  }

  async rules(): Promise<Record<string, SymbolRules>> {
    const d = await this.call<{ symbols: { symbol: string; baseAsset: string; quoteAsset: string; contractType: string; status: string; filters: Record<string, string>[] }[] }>("GET", "/fapi/v1/exchangeInfo", {}, false);
    const out: Record<string, SymbolRules> = {};
    for (const s of d.symbols) {
      if (s.quoteAsset !== "USDT" || s.contractType !== "PERPETUAL" || s.status !== "TRADING") continue;
      const f = (name: string) => s.filters.find((x) => x.filterType === name) ?? {};
      const lot = f("MARKET_LOT_SIZE").stepSize ? f("MARKET_LOT_SIZE") : f("LOT_SIZE");
      out[s.baseAsset] = { symbol: s.symbol, stepSize: Number(lot.stepSize ?? 0), minQty: Number(lot.minQty ?? 0), tickSize: Number(f("PRICE_FILTER").tickSize ?? 0), minNotional: Number(f("MIN_NOTIONAL").notional ?? 0), maxQty: Number(lot.maxQty ?? 0) };
    }
    return out;
  }
  async account() {
    const d = await this.call<{ availableBalance: string; totalMarginBalance: string }>("GET", "/fapi/v3/account");
    return { available: Number(d.availableBalance), equity: Number(d.totalMarginBalance) };
  }
  async oneWay() { return (await this.call<{ dualSidePosition: boolean }>("GET", "/fapi/v1/positionSide/dual")).dualSidePosition === false; }
  async positions() {
    const d = await this.call<{ symbol: string; positionAmt: string; entryPrice: string; markPrice: string; liquidationPrice: string }[]>("GET", "/fapi/v3/positionRisk");
    return Object.fromEntries(d.filter((p) => Number(p.positionAmt) !== 0).map((p) => [p.symbol, { qty: Number(p.positionAmt), entry: Number(p.entryPrice), mark: Number(p.markPrice), liq: Number(p.liquidationPrice) }]));
  }
  async marks() {
    const d = await this.call<{ symbol: string; markPrice: string; lastFundingRate: string }[]>("GET", "/fapi/v1/premiumIndex", {}, false);
    return Object.fromEntries(d.map((p) => [p.symbol, { price: Number(p.markPrice), funding: Number(p.lastFundingRate) }]));
  }
  /** funding yang benar-benar dibayar (negatif) atau diterima (positif) sejak waktu tertentu */
  async fundingSince(startTime: number) {
    const d = await this.call<{ income: string; time: number }[]>("GET", "/fapi/v1/income", { incomeType: "FUNDING_FEE", startTime, limit: 1000 });
    return d.map((x) => ({ amount: Number(x.income), time: Number(x.time) }));
  }
  async isolate(symbol: string, leverage: number) {
    try { await this.call("POST", "/fapi/v1/marginType", { symbol, marginType: "ISOLATED" }); }
    catch (e) { if (!(e instanceof BinanceError && e.code === -4046)) throw e; } // sudah isolated
    await this.call("POST", "/fapi/v1/leverage", { symbol, leverage });
  }
  place(params: Params) { return this.call("POST", "/fapi/v1/order", params); }
  async order(symbol: string, by: { origClientOrderId: string } | { orderId: string }) {
    const d = await this.call<{ status: string; executedQty: string; avgPrice: string }>("GET", "/fapi/v1/order", { symbol, ...by });
    return { status: d.status, qty: Number(d.executedQty), price: Number(d.avgPrice) };
  }
  placeStop(params: Params) { return this.call("POST", "/fapi/v1/algoOrder", params); }
  async stop(clientAlgoId: string) {
    const d = await this.call<{ algoStatus: string; actualOrderId?: string }>("GET", "/fapi/v1/algoOrder", { clientAlgoId });
    return { status: d.algoStatus, orderId: d.actualOrderId ? String(d.actualOrderId) : "" };
  }
  cancelStop(clientAlgoId: string) { return this.call("DELETE", "/fapi/v1/algoOrder", { clientAlgoId }); }
  openStops() { return this.call<{ clientAlgoId: string }[]>("GET", "/fapi/v1/openAlgoOrders"); }
}

export class BinanceBroker implements Broker {
  client: BinanceClient; rules: Record<string, SymbolRules>; feeRate: number; wait: number;
  constructor(client: BinanceClient, rules: Record<string, SymbolRules>, feeRate = 0.0005, wait = 500) {
    this.client = client; this.rules = rules; this.feeRate = feeRate; this.wait = wait;
  }
  private id(kind: string, coin: string) { return `aq${kind}${coin}${this.client.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`.slice(0, 36); }

  /** Tunggu status akhir. null = belum bisa dipastikan. */
  async settle(symbol: string, clientId: string) {
    for (let i = 0; i < 8; i++) {
      try {
        const o = await this.client.order(symbol, { origClientOrderId: clientId });
        if (FINAL.has(o.status)) return o;
      } catch { /* coba lagi */ }
      await new Promise((r) => setTimeout(r, this.wait));
    }
    return null;
  }

  private fill(o: { qty: number; price: number }, coin: string, side: "buy" | "sell", t: number, reason: string): Fill | null {
    return o.qty > 0 && o.price > 0 ? { t, coin, side, qty: o.qty, price: o.price, fee: o.qty * o.price * this.feeRate, reason } : null;
  }

  /** Hasil stop yang sudah terpicu di bursa; null bila belum ada isi. */
  async stopFill(state: State, coin: string, t: number): Promise<Fill | null> {
    const p = state.positions[coin], r = this.rules[coin];
    if (!p?.stopOrder || !r) return null;
    const st = await this.client.stop(p.stopOrder.clientId);
    if (!st.orderId) return null;
    const o = await this.client.order(r.symbol, { orderId: st.orderId });
    return FINAL.has(o.status) ? this.fill(o, coin, p.qty > 0 ? "sell" : "buy", t, "stop di bursa") : null;
  }

  private async dropStop(clientId: string) {
    try { await this.client.cancelStop(clientId); }
    catch (e) { console.log(`[testnet] batal stop: ${(e as Error).message}`); } // sisa yang tertinggal dibersihkan saat sinkron
  }

  async execute(state: State, order: Order, t: number, save: () => void): Promise<Fill | null> {
    const r = this.rules[order.coin];
    if (!r) return null;
    if (state.pending) throw new Error("Masih ada order yang belum jelas statusnya");
    let qty = floorStep(order.qty, r.stepSize);
    if (order.opens) {
      if (r.maxQty) qty = Math.min(qty, r.maxQty);
      if (qty < r.minQty || qty * order.price < r.minNotional) return null;
      const { available } = await this.client.account();
      if (!(available >= (qty * order.price) / (order.leverage ?? 1) * 1.05)) return null; // margin nyata tidak cukup
      await this.client.isolate(r.symbol, order.leverage ?? 1);
    } else {
      const have = (await this.client.positions())[r.symbol]?.qty ?? 0;
      if (have === 0) {
        const done = await this.stopFill(state, order.coin, t);
        if (!done) { state.killed = `posisi ${order.coin} sudah tidak ada di bursa, periksa bursa`; save(); }
        return done;
      }
      qty = floorStep(Math.min(qty, Math.abs(have)), r.stepSize);
      if (qty < r.minQty) return null;
    }
    const clientId = this.id(order.opens ? "o" : "c", order.coin);
    state.pending = { clientId, order, at: this.client.now() };
    save(); // dicatat SEBELUM dikirim: bila proses mati, order dicek, bukan dikirim ulang
    try {
      await this.client.place(orderRequest(r.symbol, order, qty, clientId));
    } catch (e) {
      console.log(`[testnet] kirim order ${order.coin}: ${(e as Error).message}`);
      if (e instanceof Rejected) { state.pending = null; save(); return null; }
    }
    const done = await this.settle(r.symbol, clientId);
    if (!done) { state.killed = "status order tidak jelas, periksa bursa"; save(); return null; }
    const fill = this.fill(done, order.coin, order.side, t, order.reason);
    if (!fill) { state.pending = null; save(); return null; }
    // posisi habis: stopnya tidak boleh tertinggal di bursa
    const p = state.positions[order.coin];
    if (!order.opens && p?.stopOrder && Math.abs(p.qty) - fill.qty < r.minQty) await this.dropStop(p.stopOrder.clientId);
    return fill;
  }

  /** Stop baru dipasang dulu, baru yang lama dibatalkan: posisi tidak pernah tanpa pengaman. */
  async protect(state: State, coin: string, save: () => void): Promise<void> {
    const p = state.positions[coin], r = this.rules[coin];
    if (!p || !r || !(p.stop > 0)) return;
    const qty = floorStep(Math.abs(p.qty), r.stepSize), price = floorStep(p.stop, r.tickSize);
    const old = p.stopOrder;
    if (old && old.price === price && old.qty === qty) return;
    if (qty < r.minQty) return;
    const clientId = this.id("x", coin);
    p.stopOrder = { clientId, qty, price };
    save();
    try {
      await this.client.placeStop(stopRequest(r.symbol, p.qty, qty, price, clientId));
    } catch (e) {
      console.log(`[testnet] stop ${coin}: ${(e as Error).message}. Stop tetap dijaga oleh bot.`);
      // pasti ditolak: kembalikan catatan stop lama. Tidak jelas: catatan baru dipertahankan dan dicek saat sinkron.
      if (e instanceof Rejected) { p.stopOrder = old; save(); }
      return;
    }
    if (old) await this.dropStop(old.clientId);
  }
}

/** Samakan buku bot dengan testnet: order tertunda, stop yang sudah jalan, posisi, funding, stop yatim. */
export async function syncTestnet(s: State, broker: BinanceBroker, save: () => void, log: (f: Fill) => void, t: number, cfg: Config): Promise<void> {
  const { client, rules } = broker;
  const add = (f: Fill) => log(applyFill(s, f));
  if (s.pending) {
    const { clientId, order, at } = s.pending;
    const o = await client.order(rules[order.coin].symbol, { origClientOrderId: clientId }).catch(() => null);
    if (!o || !FINAL.has(o.status)) {
      if (t - at > 5 * 60_000) s.killed = "status order tidak jelas, periksa bursa";
      return save();
    }
    s.pending = null;
    if (o.qty > 0) {
      add({ t, coin: order.coin, side: order.side, qty: o.qty, price: o.price, fee: o.qty * o.price * broker.feeRate, reason: `${order.reason} (dipulihkan)` });
      const p = s.positions[order.coin];
      if (p && order.opens && order.atr) { protectNew(p, order.atr, cfg); p.leverage = order.leverage; }
    }
    save();
  }
  const filling = new Set<string>();
  for (const [coin, p] of Object.entries(s.positions)) {
    if (!p.stopOrder) continue;
    const st = await client.stop(p.stopOrder.clientId).catch((e) => (e instanceof BinanceError ? { status: "CANCELED", orderId: "" } : null));
    if (!st || st.status === "NEW" || st.status === "TRIGGERING") continue;
    const fill = await broker.stopFill(s, coin, t).catch(() => null);
    if (st.orderId && !fill) { filling.add(coin); continue; } // terpicu tetapi belum selesai terisi
    delete p.stopOrder;
    if (fill) add(fill);
    save();
  }
  const real = await client.positions();
  const known = new Set<string>();
  for (const [coin, p] of Object.entries(s.positions)) {
    const r = rules[coin], x = r && real[r.symbol];
    if (r) known.add(r.symbol);
    if (filling.has(coin)) continue;
    if (!x && p.stopOrder) { // stop bisa terpicu di antara dua pemeriksaan
      const fill = await broker.stopFill(s, coin, t).catch(() => null);
      if (fill) { delete p.stopOrder; add(fill); if (!s.positions[coin]) continue; }
    }
    if (!x || Math.abs(x.qty - p.qty) > r.stepSize / 2) s.killed = `posisi ${coin} tidak cocok dengan bursa (stop, likuidasi, atau order manual), periksa bursa`;
    else { p.mark = x.mark; if (x.liq > 0) p.liq = x.liq; }
  }
  const unknown = Object.keys(real).find((symbol) => !known.has(symbol));
  if (unknown) s.killed = `ada posisi ${unknown} di bursa yang tidak dibuat bot, periksa bursa`;
  // funding nyata dari bursa
  const since = s.lastFunding ?? s.createdAt;
  for (const f of await client.fundingSince(since + 1)) {
    if (f.time <= since) continue;
    s.cash += f.amount; s.funding = (s.funding ?? 0) - f.amount; s.lastFunding = Math.max(s.lastFunding ?? since, f.time);
  }
  markAll(s);
  save();
  if (s.killed) return;
  const mine = new Set(Object.values(s.positions).map((p) => p.stopOrder?.clientId));
  for (const o of await client.openStops()) if (o.clientAlgoId.startsWith("aqx") && !mine.has(o.clientAlgoId)) await client.cancelStop(o.clientAlgoId).catch(() => {});
  for (const [coin, p] of Object.entries(s.positions)) if (!p.stopOrder) await broker.protect(s, coin, save);
}
