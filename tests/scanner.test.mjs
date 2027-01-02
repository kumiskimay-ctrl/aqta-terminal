import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_CONTROL, futuresConfig, sanitizeControl } from "@/server/bot/config";
import { analyze, correlation, decisionsFrom, macdHist, rsi, structure, view } from "@/server/bot/scanner";
import { applyFill, initialState, sizeFutures } from "@/server/bot/portfolio";
import { decideCycle, PaperBroker } from "@/server/bot/engine";
import { renderPage } from "@/server/bot/view";
import { createScanner } from "../bot/scan.mjs";
import { markFeed } from "../bot/futures-data.mjs";

const cfg = futuresConfig(DEFAULT_CONTROL);
const H = 3_600_000;
/** lilin buatan: tren dengan gelombang. Hanya untuk uji. */
const series = (drift, n = 250, step = H, end = Math.floor(Date.now() / step) * step - step, base = 100) => Array.from({ length: n }, (_, i) => {
  // gelombang berakhir di kaki yang searah tren, agar ada puncak dan lembah bertingkat
  const dir = Math.sign(drift);
  const p = (j) => base * Math.exp(drift * j + dir * 0.02 * Math.sin((2 * Math.PI * (j - (n - 1))) / 24 + 0.9));
  const c = p(i), o = p(Math.max(0, i - 1));
  return { t: end - (n - 1 - i) * step, o, h: Math.max(o, c) * 1.004, l: Math.min(o, c) * 0.996, c, v: 1e7, tb: drift > 0 ? 5.6e6 : 4.4e6 };
});
const all = (drift) => Object.fromEntries(["5m", "15m", "1h", "4h", "1d"].map((tf) => [tf, series(drift)]));

test("indikator: RSI, MACD, struktur, dan sapuan", () => {
  assert.equal(rsi([1, 2, 3, 4, 5]), 100);
  assert.equal(rsi([5, 4, 3, 2, 1]), 0);
  assert.ok(macdHist(series(0.004).map((b) => b.c)) > 0);
  assert.ok(view(series(0.004)).score > 0.4);
  assert.ok(view(series(-0.004)).score < -0.4);
  assert.equal(view(series(0.004, 20)), null);
  const bars = series(0.003);
  const last = bars.at(-1);
  assert.ok(structure([...bars, { ...last, t: last.t + H, h: last.h * 1.2, c: last.h * 1.19 }]).bos === 1);
});

test("peluang: long dan short, biaya dan funding mengurangi, arah besar yang berlawanan ditolak", () => {
  const long = analyze("AAA", all(0.004), { funding: 0.0001 }, cfg, 5e7);
  assert.equal(long.side, "LONG");
  assert.equal(analyze("BBB", all(-0.004), { funding: 0 }, cfg, 5e7).side, "SHORT");
  assert.ok(analyze("AAA", all(0.004), { funding: 0.003 }, cfg, 5e7).netR < long.netR);
  const mixed = analyze("CCC", { ...all(0.004), "1d": series(-0.004) }, { funding: 0 }, cfg, 5e7);
  assert.equal(mixed.side, null);
  assert.equal(analyze("AAA", all(0.004), { funding: 0, spread: 0.01 }, cfg, 5e7).side, null);
  // tidak melawan arah BTC; posisi ditutup bila sinyal berbalik
  assert.deepEqual(decisionsFrom([long], { regime: "turun", pStress: 0, scale: 1 }, {}), []);
  assert.equal(decisionsFrom([long], { regime: "datar", pStress: 0, scale: 1 }, { AAA: -1 })[0].action, "EXIT");
  assert.ok(correlation(series(0.001), series(0.001)) > 0.99);
});

test("portofolio banyak koin: paling banyak 5 posisi, paparan <= saldo, tidak ganda", async () => {
  const list = Array.from({ length: 20 }, (_, i) => ({ ...analyze(`K${i}`, all(0.004), { funding: 0 }, cfg, 5e7), rank: 20 - i }));
  const s = initialState(1000, 0);
  const ctx = { cfg, broker: new PaperBroker(cfg), save() {}, log() {}, signals: (h) => ({ market: { regime: "naik", pStress: 0, scale: 1 }, decisions: decisionsFrom(list, { regime: "naik" }, h) }) };
  await decideCycle(s, ctx, {}, H, true);
  const held = Object.entries(s.positions);
  assert.ok(held.length >= 1 && held.length <= 5);
  assert.ok(held.reduce((a, [, p]) => a + p.qty * p.mark, 0) <= s.equity + 1);
  assert.ok(held.every(([, p]) => p.stop > 0 && p.liq < p.stop));
  const before = JSON.stringify(s.positions);
  await decideCycle(s, ctx, {}, H, true);
  assert.equal(JSON.stringify(s.positions), before);
  // korelasi tinggi memperkecil posisi berikutnya
  const one = initialState(1000, 0);
  applyFill(one, { t: 1, coin: "ZZZ", side: "buy", qty: 20, price: 10, fee: 0, reason: "uji" });
  Object.assign(one.positions.ZZZ, { stop: 9.2 });
  const d = { coin: "YYY", action: "LONG", why: "uji", rank: 1, atr: 2, price: 100, vol: 0.002 };
  assert.ok(sizeFutures(one, cfg, { ...d, corr: { ZZZ: 1 } }, { scale: 1 }).qty <= sizeFutures(one, cfg, { ...d, corr: { ZZZ: 0 } }, { scale: 1 }).qty);
});

function fakeApi() {
  const rules = (symbol, status = "TRADING") => ({ symbol, status, stepSize: 0.001, minQty: 0.001, maxQty: 1e9, tickSize: 0.0001, minNotional: 5 });
  const a = { list: { BTC: rules("BTCUSDT"), ETH: rules("ETHUSDT"), NEW: rules("NEWUSDT"), TINY: rules("TINYUSDT"), OLD: rules("OLDUSDT", "SETTLING") }, calls: [], fail: false };
  a.contracts = async () => a.list;
  a.tickers = async () => Object.fromEntries(Object.values(a.list).map((r) => [r.symbol, r.symbol === "TINYUSDT" ? 1000 : 1e9]));
  a.klines = async (symbol, tf) => { if (a.fail) throw new Error("putus"); a.calls.push(`${symbol}:${tf}`); const step = { "5m": 3e5, "15m": 9e5, "1h": H, "4h": 4 * H, "1d": 24 * H }[tf]; return series(symbol === "ETHUSDT" ? -0.004 : 0.004, symbol === "NEWUSDT" ? 20 : 250, step); };
  a.oiChange = async () => 0.05;
  a.book = async () => ({ bookImbalance: 0.1, spread: 0.0001 });
  return a;
}
const feed = { read: async () => ({ BTCUSDT: { price: 100, funding: 0.0001 }, ETHUSDT: { price: 100, funding: 0 } }), source: () => "REST" };

test("pemindai: semua kontrak aktif dari bursa, yang sepi dan baru dilewati, listing baru dan delisting terdeteksi", async () => {
  const api = fakeApi(), events = [];
  const sc = createScanner({ api, feed, onEvent: (e) => events.push(e) });
  await sc.refresh(cfg, {});
  const r = sc.report();
  assert.equal(r.error, "");
  assert.equal(r.total, 5);
  assert.equal(r.active, 4);
  // semua kontrak tampil, yang tidak layak beserta alasannya
  assert.equal(r.rows.length, 5);
  assert.equal(r.analyzed, 2);
  const why = Object.fromEntries(r.rows.map((x) => [x.coin, x.why]));
  assert.match(why.TINY, /sepi/);
  assert.match(why.NEW, /koin baru/);
  assert.match(why.OLD, /tidak aktif \(SETTLING\)/);
  assert.ok(r.rows.filter((x) => ["TINY", "NEW", "OLD"].includes(x.coin)).every((x) => x.side === null));
  assert.ok(api.calls.includes("BTCUSDT:5m") && api.calls.includes("BTCUSDT:1d"));
  assert.ok(sc.decide({}).decisions.some((d) => d.coin === "BTC" && d.action === "LONG"));
  // delisting dan listing baru pada penemuan berikutnya
  const real = Date.now;
  api.list.BTC = { ...api.list.BTC }; api.list.ETH = { ...api.list.ETH, status: "SETTLING" }; api.list.SOL = { ...api.list.BTC, symbol: "SOLUSDT" };
  Date.now = () => real() + 11 * 60_000;
  try { await sc.refresh(cfg, {}, true); } finally { Date.now = real; }
  assert.deepEqual(events, [{ added: ["SOL"], gone: ["ETH"] }]);
});

test("pemindai: data gagal tidak menghasilkan keputusan", async () => {
  const api = fakeApi(); api.fail = true;
  const sc = createScanner({ api, feed });
  await sc.refresh(cfg, {});
  assert.equal(sc.result(), null);
  assert.equal(sc.decide({}), null);
  assert.match(sc.report().error, /data acuan pasar BTC/);
});

test("harga mark: WebSocket dipakai, REST cadangan bila diam", async () => {
  let socket;
  class WS { constructor(url) { assert.match(url, /\/market\/ws\/!markPrice@arr/); socket = this; } close() {} }
  const f = markFeed(WS);
  socket.onmessage({ data: JSON.stringify([{ s: "BTCUSDT", p: "100", r: "0.0001" }]) });
  assert.equal((await f.read()).BTCUSDT.price, 100);
  assert.equal(f.source(), "WebSocket");
  const real = globalThis.fetch, now = Date.now;
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => [{ symbol: "ETHUSDT", markPrice: "50", lastFundingRate: "0" }] });
  Date.now = () => now() + 60_000;
  try {
    const marks = await f.read();
    assert.equal(f.source(), "REST");
    assert.equal(marks.ETHUSDT.price, 50);
    assert.equal(marks.BTCUSDT, undefined); // harga basi tidak dipakai
  } finally { globalThis.fetch = real; Date.now = now; f.close(); }
});

test("dasbor: pindaian berhalaman, harga koin murah tidak jadi 0", () => {
  assert.equal(sanitizeControl({}).futuresScan, "all");
  const rows = Array.from({ length: 75 }, (_, i) => ({ coin: `K${i}`, price: 0.00001234, score: 0.5, side: "LONG", netR: 1.7, funding: 0.0001, oiChange: null, volume24h: 3e7, tf: { "1h": 0.5 }, tags: [], why: "layak" }));
  const page = (p) => renderPage({ admin: false, control: DEFAULT_CONTROL, tab: "pindai", page: p, now: 1, state: null, live: null, fills: [], status: null, test: null, lab: null, liveRaw: null, scan: JSON.stringify({ at: 1, error: "", source: "REST", total: 80, active: 78, rows, analyzed: 75, eligible: 75, reference: "BTC" }) });
  assert.match(page(1), /Halaman 1 dari 3/);
  assert.match(page(1), /0,00001234/);
  assert.ok(!page(1).includes(">K30<"));
  assert.match(page(3), />K74</);
});

test("tanpa BTC di bursa: acuan dan mesin tetap jalan dengan koin lain", async () => {
  const api = fakeApi();
  api.list = { AAA: { ...api.list.BTC, symbol: "AAAUSDT" }, BBB: { ...api.list.BTC, symbol: "BBBUSDT" } };
  const sc = createScanner({ api, feed });
  await sc.refresh(cfg, {});
  assert.equal(sc.report().error, "");
  assert.ok(["AAA", "BBB"].includes(sc.report().reference));
  assert.ok(sc.decide({}).decisions.length > 0);
});
