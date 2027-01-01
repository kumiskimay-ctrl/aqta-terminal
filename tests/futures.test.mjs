import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { DEFAULT_CONFIG as C, DEFAULT_CONTROL, futuresConfig, sanitizeControl } from "@/server/bot/config";
import { liqPrice, planTrade } from "@/server/bot/leverage";
import { applyFill, applyFunding, initialState, sizeFutures, trigger } from "@/server/bot/portfolio";
import { closePosition, decideCycle, guard, PaperBroker } from "@/server/bot/engine";
import { BinanceBroker, BinanceClient, syncTestnet, TESTNET } from "@/server/bot/binance";

const cfg = { ...futuresConfig(DEFAULT_CONTROL), slippage: 0, feeRate: 0.0005 };
const base = { side: 1, price: 100, stopDist: 4, equity: 1000, riskPerTrade: 0.01, riskScale: 1, maxPosition: 0.25, maxLeverage: 2, maxGross: 1, maxPortfolioRisk: 0.02, marginReserve: 0.3, liqBuffer: 3, annualVol: 0.5, minNotional: 10, liquidity: Infinity, open: [] };

test("leverage: ukuran dari risiko dulu, leverage serendah mungkin, tidak melewati batas", () => {
  const p = planTrade(base);
  assert.equal(p.ok, true);
  assert.equal(p.leverage, 1);                          // muat tanpa pinjaman
  assert.ok(Math.abs(p.risk - 10) < 1e-9);              // tepat 1% saldo
  assert.ok(Math.abs(p.qty - 2.5) < 1e-9);
  // margin bebas sempit: leverage naik secukupnya, tidak pernah di atas batas
  const tight = planTrade({ ...base, maxGross: 3, open: [{ side: -1, risk: 5, notional: 600, margin: 600, rho: 0.8 }] });
  assert.equal(tight.ok, true);
  assert.equal(tight.leverage, 2);
  assert.ok(tight.margin <= 100 + 1e-9);
  // stop lebar + leverage tinggi = terlalu dekat likuidasi
  const wide = planTrade({ ...base, stopDist: 20, maxLeverage: 10, annualVol: 0.05, open: [{ side: -1, risk: 0, notional: 0, margin: 690, rho: 0.8 }] });
  assert.equal(wide.ok, true);
  assert.equal(wide.leverage, 1);
  // pasar bergejolak: tanpa leverage
  assert.equal(planTrade({ ...base, annualVol: 1.2, maxGross: 3, open: [{ side: -1, risk: 0, notional: 0, margin: 600, rho: 0.8 }] }).leverage, 1);
});

test("leverage: ditolak bila tidak aman; risiko gabungan posisi searah dibatasi", () => {
  assert.equal(planTrade({ ...base, stopDist: 40 }).ok, false); // likuidasi tidak cukup jauh bahkan di 1x
  const same = { side: 1, risk: 10, notional: 250, margin: 250, rho: 0.8 };
  const second = planTrade({ ...base, maxPortfolioRisk: 0.015, open: [same] });
  const total = Math.sqrt(100 + second.risk ** 2 + 2 * 0.8 * 10 * second.risk);
  assert.ok(second.ok && second.risk < 10 && total <= 15 + 1e-6);
  assert.equal(planTrade({ ...base, maxPortfolioRisk: 0.009, open: [same] }).ok, false);
  assert.equal(planTrade({ ...base, equity: 0 }).ok, false);
});

test("batas pengaturan: leverage pengguna maksimal 3x", () => {
  assert.equal(sanitizeControl({ maxLeverage: 50 }).maxLeverage, 3);
  assert.equal(sanitizeControl({}).maxLeverage, 2);
  assert.equal(futuresConfig(sanitizeControl({})).allowShort, true);
});

test("tanpa martingale: posisi tidak ditambah, dan sesudah rugi ukuran tidak naik", () => {
  const d = { coin: "BTC", action: "LONG", why: "uji", rank: 1, atr: 2, price: 100, vol: 0.002 };
  const s = initialState(1000, 0), first = sizeFutures(s, cfg, d, { scale: 1 });
  assert.ok(first && first.leverage <= 2);
  applyFill(s, { t: 1, coin: "BTC", side: "buy", qty: first.qty, price: 100, fee: 0, reason: "uji" });
  assert.equal(sizeFutures(s, cfg, d, { scale: 1 }), null);
  const lost = { ...initialState(1000, 0), equity: 920, cash: 920 };
  assert.ok(sizeFutures(lost, cfg, d, { scale: 1 }).qty < first.qty);
});

test("short: untung saat harga turun; likuidasi dan funding dihitung", async () => {
  const s = initialState(1000, 0), fills = [];
  const ctx = { cfg, broker: new PaperBroker(cfg), save() {}, log: (f) => fills.push(f) };
  applyFill(s, { t: 1, coin: "BTC", side: "sell", qty: 2, price: 100, fee: 0, reason: "uji" });
  const p = s.positions.BTC;
  Object.assign(p, { stop: 108, target: 0, leverage: 2, liq: liqPrice(-1, 100, 2, 0.01), mark: 90 });
  await closePosition(s, ctx, "BTC", 90, 2, "ambil untung");
  assert.ok(s.equity > 1019 && fills[0].pnl > 19);
  // harga melompat melewati likuidasi
  assert.ok(Math.abs(liqPrice(1, 100, 2, 0.01) - 50.505) < 0.01);
  assert.deepEqual(trigger({ qty: 1, stop: 90, target: 0, liq: 50, partial: false }, 40, 45, 35), { kind: "stop", price: 50, liquidated: true });
  assert.equal(trigger({ qty: 1, stop: 90, target: 0, liq: 50, partial: false }, 95, 96, 85).liquidated, undefined);
  // funding: sekali per periode 8 jam; tarif positif dibayar long, diterima short
  const f = initialState(1000, 0);
  applyFill(f, { t: 1, coin: "BTC", side: "sell", qty: 1, price: 100, fee: 0, reason: "uji" });
  assert.equal(applyFunding(f, { BTC: 0.001 }, 8 * 3_600_000), 0);
  assert.ok(Math.abs(applyFunding(f, { BTC: 0.001 }, 16 * 3_600_000) + 0.1) < 1e-9);
  assert.equal(applyFunding(f, { BTC: 0.001 }, 17 * 3_600_000), 0);
  assert.ok(applyFunding(f, {}, 24 * 3_600_000) > 0); // tarif tidak diketahui = dianggap biaya
});

/** Bursa futures tiruan. Hanya untuk uji. */
function exchange() {
  const x = { positions: {}, orders: {}, algos: {}, calls: [], income: [], drop: null, price: 100, available: 5000, nextId: 1 };
  const reply = (status, body) => ({ status, json: async () => body });
  x.fire = (clientAlgoId) => {
    const a = x.algos[clientAlgoId], id = String(x.nextId++);
    x.orders[id] = { status: "FILLED", executedQty: a.quantity, avgPrice: a.triggerPrice };
    Object.assign(a, { algoStatus: "FINISHED", actualOrderId: id });
    delete x.positions[a.symbol];
  };
  x.http = async (url, init) => {
    const u = new URL(url), path = u.pathname, q = Object.fromEntries(init.method === "POST" ? new URLSearchParams(init.body) : u.searchParams);
    assert.equal(u.origin, TESTNET);
    x.calls.push(`${init.method} ${path}`);
    if (q.signature) {
      const raw = (init.method === "POST" ? init.body : u.search.slice(1)).replace(/&signature=.*$/, "");
      assert.equal(q.signature, createHmac("sha256", "rahasia").update(raw).digest("hex"));
    }
    const cut = () => { if (x.drop === `${init.method} ${path}`) { x.drop = null; throw new Error("koneksi putus"); } };
    if (path === "/fapi/v3/account") return reply(200, { availableBalance: String(x.available), totalMarginBalance: "5000" });
    if (path === "/fapi/v1/marginType") return reply(400, { code: -4046, msg: "No need to change margin type." });
    if (path === "/fapi/v1/leverage") return reply(200, {});
    if (path === "/fapi/v3/positionRisk") return reply(200, Object.entries(x.positions).map(([symbol, qty]) => ({ symbol, positionAmt: String(qty), entryPrice: "100", markPrice: String(x.price), liquidationPrice: "0" })));
    if (path === "/fapi/v1/income") return reply(200, x.income);
    if (path === "/fapi/v1/openAlgoOrders") return reply(200, Object.values(x.algos).filter((a) => a.algoStatus === "NEW"));
    if (path === "/fapi/v1/order" && init.method === "POST") {
      const signed = (q.side === "BUY" ? 1 : -1) * Number(q.quantity), have = x.positions[q.symbol] ?? 0;
      if (q.reduceOnly === "true" && Math.sign(signed) === Math.sign(have || signed)) return reply(400, { code: -2022, msg: "ReduceOnly Order is rejected." });
      const next = Number((have + signed).toFixed(8));
      if (next) x.positions[q.symbol] = next; else delete x.positions[q.symbol];
      x.orders[q.newClientOrderId] = { status: "FILLED", executedQty: q.quantity, avgPrice: String(x.price) };
      cut();
      return reply(200, {});
    }
    if (path === "/fapi/v1/order") {
      const o = x.orders[q.origClientOrderId ?? q.orderId];
      return o ? reply(200, o) : reply(400, { code: -2013, msg: "Order does not exist." });
    }
    if (path === "/fapi/v1/algoOrder" && init.method === "POST") {
      assert.equal(q.algoType, "CONDITIONAL"); assert.equal(q.reduceOnly, "true");
      x.algos[q.clientAlgoId] = { ...q, algoStatus: "NEW", actualOrderId: "" };
      cut();
      return reply(200, {});
    }
    if (path === "/fapi/v1/algoOrder") {
      const a = x.algos[q.clientAlgoId];
      if (!a) return reply(400, { code: -2013, msg: "Order does not exist." });
      if (init.method === "DELETE") a.algoStatus = "CANCELED";
      return reply(200, a);
    }
    throw new Error(`tidak dikenal ${path}`);
  };
  x.rules = { BTC: { symbol: "BTCUSDT", stepSize: 0.001, minQty: 0.001, tickSize: 0.1, minNotional: 5 } };
  x.broker = new BinanceBroker(new BinanceClient("kunci", "rahasia", x.http), x.rules, 0.0005, 0);
  x.stops = () => Object.values(x.algos).filter((a) => a.algoStatus === "NEW");
  return x;
}
const live = (x) => { const s = initialState(1000, 0), fills = []; return { s, fills, ctx: { cfg, broker: x.broker, save() {}, log: (f) => fills.push(f) } }; };
const open = { coin: "BTC", side: "sell", qty: 2.0004, price: 100, reason: "uji", opens: true, atr: 2, leverage: 2 };
const enter = async (x, s) => {
  const f = await x.broker.execute(s, open, 1, () => {});
  applyFill(s, f); s.pending = null;
  Object.assign(s.positions.BTC, { stop: 105.04, target: 90, leverage: 2 });
  await x.broker.protect(s, "BTC", () => {});
  return f;
};

test("testnet: short isolated, stop reduceOnly, geser stop tanpa celah, tutup membatalkan stop", async () => {
  const x = exchange(), { s, ctx } = live(x);
  const f = await enter(x, s);
  assert.equal(f.qty, 2);                                         // dibulatkan ke langkah bursa
  assert.ok(x.calls.indexOf("POST /fapi/v1/leverage") < x.calls.indexOf("POST /fapi/v1/order"));
  assert.equal(x.stops().length, 1);
  assert.equal(x.stops()[0].side, "BUY");
  assert.equal(x.stops()[0].triggerPrice, "105");
  s.positions.BTC.stop = 103;
  x.calls.length = 0;
  await x.broker.protect(s, "BTC", () => {});
  assert.ok(x.calls.indexOf("POST /fapi/v1/algoOrder") < x.calls.indexOf("DELETE /fapi/v1/algoOrder"));
  assert.equal(x.stops().length, 1);
  await closePosition(s, ctx, "BTC", 100, 2, "uji tutup");
  assert.deepEqual(s.positions, {});
  assert.equal(x.stops().length, 0);
  assert.deepEqual(x.positions, {});
  assert.ok(!x.calls.some((c) => /withdraw|transfer/i.test(c)));
});

test("testnet: koneksi putus setelah order diterima tidak mengirim dua kali", async () => {
  const x = exchange(), { s } = live(x);
  x.drop = "POST /fapi/v1/order";
  const f = await x.broker.execute(s, open, 1, () => {});
  assert.equal(f.qty, 2);
  assert.equal(x.positions.BTCUSDT, -2);
  await assert.rejects(() => x.broker.execute(s, open, 2, () => {}), /belum jelas/);
});

test("testnet: proses mati sesudah kirim, dipulihkan tanpa order baru dan diberi stop", async () => {
  const x = exchange(), { s } = live(x);
  await x.broker.execute(s, open, 1, () => {}); // pending tersimpan, proses "mati"
  x.calls.length = 0;
  await syncTestnet(s, x.broker, () => {}, () => {}, 2, cfg);
  assert.equal(s.pending, null);
  assert.equal(s.positions.BTC.qty, -2);
  assert.equal(x.stops().length, 1);
  assert.ok(!x.calls.includes("POST /fapi/v1/order"));
  await syncTestnet(s, x.broker, () => {}, () => {}, 3, cfg);
  assert.equal(x.stops().length, 1);
  assert.equal(s.killed, null);
});

test("testnet: margin tidak cukup tidak mengirim; pasang stop putus tidak membuat ganda", async () => {
  const x = exchange(), { s } = live(x);
  x.available = 10;
  assert.equal(await x.broker.execute(s, open, 1, () => {}), null);
  assert.ok(!x.calls.includes("POST /fapi/v1/order"));
  x.available = 5000; x.drop = "POST /fapi/v1/algoOrder";
  await enter(x, s);
  await x.broker.protect(s, "BTC", () => {});
  await syncTestnet(s, x.broker, () => {}, () => {}, 2, cfg);
  assert.equal(x.stops().length, 1);
});

test("testnet: stop yang terpicu tercatat; funding ikut; posisi tidak cocok menghentikan bot", async () => {
  const x = exchange(), { s, fills, ctx } = live(x);
  await enter(x, s);
  x.fire(s.positions.BTC.stopOrder.clientId);
  x.income = [{ income: "-0.5", time: 10 }];
  await syncTestnet(s, x.broker, () => {}, ctx.log, 20, cfg);
  assert.equal(fills.at(-1).reason, "stop di bursa");
  assert.deepEqual(s.positions, {});
  assert.equal(s.funding, 0.5);
  await syncTestnet(s, x.broker, () => {}, ctx.log, 30, cfg);
  assert.equal(s.funding, 0.5);           // tidak dihitung dua kali
  assert.equal(s.killed, null);
  x.positions.ETHUSDT = 1;
  await syncTestnet(s, x.broker, () => {}, ctx.log, 40, cfg);
  assert.match(s.killed, /tidak dibuat bot/);
});

test("testnet: posisi hilang di bursa (likuidasi/manual) menghentikan bot, tidak membuka kebalikannya", async () => {
  const x = exchange(), { s, ctx } = live(x);
  await enter(x, s);
  delete x.positions.BTCUSDT;
  x.calls.length = 0;
  await closePosition(s, ctx, "BTC", 100, 2, "uji");
  assert.match(s.killed, /sudah tidak ada/);
  assert.ok(!x.calls.includes("POST /fapi/v1/order"));
});

test("siklus penuh futures: tren turun membuka SHORT dengan stop dan harga likuidasi", async () => {
  const H = 3_600_000;
  const bars = Array.from({ length: 300 }, (_, i) => { const p = (j) => 500 * 0.998 ** j * (1 + 0.002 * Math.sin(j)); const c = p(i), o = p(Math.max(0, i - 1)); return { t: i * H, o, h: Math.max(o, c) * 1.002, l: Math.min(o, c) * 0.998, c, v: 1e9, tb: 4e8 }; });
  const s = initialState(1000, 0), fills = [];
  const ctx = { cfg, broker: new PaperBroker(cfg), save() {}, log: (f) => fills.push(f) };
  await decideCycle(s, ctx, { BTC: bars }, bars.at(-1).t, true);
  const p = s.positions.BTC;
  assert.ok(p && p.qty < 0, "harus short");
  assert.ok(p.stop > p.entry && p.liq > p.stop && p.leverage <= 2);
  await guard(s, ctx, { BTC: { o: p.stop * 1.001, h: p.stop * 1.001, l: p.stop, c: p.stop } }, bars.at(-1).t + H);
  assert.deepEqual(s.positions, {});
  assert.equal(fills.at(-1).side, "buy");
});

test("dasbor futures: leverage dan likuidasi tampil; testnet hanya admin; tidak ada tombol uang asli", async () => {
  const { renderPage } = await import("@/server/bot/view");
  const s = initialState(1000, 0);
  applyFill(s, { t: 1, coin: "BTC", side: "sell", qty: 2, price: 100, fee: 0.1, reason: "uji" });
  Object.assign(s.positions.BTC, { stop: 105, target: 90, leverage: 2, liq: 148.5, mark: 95 });
  const page = (admin) => renderPage({ admin, control: DEFAULT_CONTROL, tab: "futures", now: 1, state: null, live: null, fills: [], status: null, test: null, lab: null, liveRaw: null, futures: s, futuresFills: [], testnet: null });
  assert.match(page(false), /Leverage 2x/);
  assert.match(page(false), /likuidasi 148,5/);
  assert.match(page(false), /Uang asli futures tidak tersedia/);
  assert.doesNotMatch(page(false), /Testnet Binance/);
  assert.match(page(true), /Testnet Binance/);
});

test("riset futures: mesin diputar ulang dengan long/short dan margin", async () => {
  const { replay } = await import("@/server/bot/report");
  const H = 3_600_000;
  const bars = Array.from({ length: 900 }, (_, i) => { const p = (j) => 300 + 60 * Math.sin(j / 90) + 2 * Math.sin(j / 3); const c = p(i), o = p(Math.max(0, i - 1)); return { t: i * H, o, h: Math.max(o, c) + 1, l: Math.min(o, c) - 1, c, v: 1e9, tb: 5e8 }; });
  const r = await replay({ BTC: bars }, cfg, { stress: 2 });
  assert.ok(Number.isFinite(r.ret) && r.maxDd < 0.2);
});
