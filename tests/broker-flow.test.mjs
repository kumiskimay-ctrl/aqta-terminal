import test from "node:test";
import assert from "node:assert/strict";
import { parseBrokerCsv, inventoryByBroker, brokerStalker, flowPhases, aggregateDone, sectorRotation, seasonality, balancePosition, simulateBrokerFeed, avgPrice, pearson } from "../src/lib/stocks/brokerFlow.ts";

test("harga rata-rata = nilai / (lot*100)", () => { assert.equal(avgPrice(1_000_000, 100), 100); assert.equal(avgPrice(1, 0), null); });
test("parser CSV: alias header, baris rusak dihitung", () => {
  const r = parseBrokerCsv("date,stock,broker,buy_lot,buy_val,sell_lot,sell_val\n2026-01-05,bbca,ak,10,1000000,5,500000\nrusak,x\n2026-01-06,BBCA,BK,-1,0,0,0");
  assert.equal(r.rows.length, 1); assert.equal(r.rows[0].s, "BBCA"); assert.equal(r.rows[0].b, "AK"); assert.equal(r.skipped, 2);
});
test("inventory: broker AK yang menumpuk saat harga naik ditetapkan pengendali", () => {
  const f = simulateBrokerFeed("TEST", 90);
  const r = inventoryByBroker(f.rows, "TEST", f.closes);
  assert.equal(r.brokers[0].broker, "AK"); assert.ok(r.controllers.includes("AK"), r.controllers.join());
  assert.ok(r.brokers.find((b) => b.broker === "AK").corrPrice > 0.3);
});
test("inventory: data pendek tidak menetapkan pengendali", () => {
  const f = simulateBrokerFeed("TEST", 8);
  const r = inventoryByBroker(f.rows, "TEST", f.closes.slice(0, 3));
  assert.equal(r.controllers.length, 0);
});
test("stalker: top net buy dan sell terpisah, jumlah netto konsisten", () => {
  const rows = [
    { d: "2026-01-05", s: "AAA", b: "ZP", bl: 100, bv: 100 * 100 * 500, sl: 0, sv: 0 },
    { d: "2026-01-05", s: "BBB", b: "ZP", bl: 0, bv: 0, sl: 50, sv: 50 * 100 * 200 },
  ];
  const r = brokerStalker(rows, "ZP");
  assert.equal(r.buys[0].stock, "AAA"); assert.equal(r.sells[0].stock, "BBB"); assert.equal(r.buys[0].avgBuy, 500); assert.equal(r.totalNetVal, 5_000_000 - 1_000_000);
});
test("fase: konsentrasi pembeli + harga datar = Akumulasi Besar; harga naik = Markup", () => {
  const mk = (up) => { const f = simulateBrokerFeed("X", 60); const cl = f.closes.map((c, i) => ({ d: c.d, c: up ? 100 + i * 2 : 100 + Math.sin(i) })); return { rows: f.rows, cl }; };
  const a = mk(false), b = mk(true);
  const only = (x) => flowPhases(x.rows.filter((r) => r.d >= x.cl[10].d && r.d <= x.cl[40].d), new Map([["X", x.cl]]))[0].phase;
  assert.equal(only(a), "Akumulasi Besar"); assert.equal(only(b), "Markup");
});
test("done detail: HAKA/HAKI, big lot, crossing broker sama", () => {
  const T = [
    { t: "2026-01-05T09:00:01", price: 100, lot: 10, buyer: "AK", seller: "BK", side: "HAKA" },
    { t: "2026-01-05T09:00:02", price: 99, lot: 20, buyer: "ZP", seller: "AK", side: "HAKI" },
    { t: "2026-01-05T09:10:00", price: 99, lot: 5000, buyer: "MG", seller: "MG", side: "HAKA" },
    { t: "2026-01-05T10:00:00", price: 100, lot: 10, buyer: "CC", seller: "KZ" },
  ];
  const r = aggregateDone(T);
  assert.equal(r.haka.lot, 5010 + 10); assert.equal(r.haki.lot, 20); assert.equal(r.inferred, 1);
  assert.equal(r.bigLots[0].lot, 5000); assert.equal(r.crossings.length, 1);
});
test("rotasi sektor: sektor yang menguat masuk Leading/Improving, jumlah kuadran valid", () => {
  const n = 200, mk = (code, sector, g) => { const adj = []; let p = 100; for (let i = 0; i < n; i++) { p *= 1 + g + Math.sin(i * 0.3 + code.length) * 0.002; adj.push(p); } return { code, sector, t: adj.map((_, i) => i), c: adj, adj, vol: adj.map(() => 1) }; };
  const px = [mk("A1", "S1", 0.004), mk("A2", "S1", 0.004), mk("A3", "S1", 0.004), mk("B1", "S2", -0.003), mk("B2", "S2", -0.003), mk("B3", "S2", -0.003)];
  const r = sectorRotation(px); assert.equal(r.length, 2); assert.ok(["Leading", "Improving", "Weakening"].includes(r[0].quadrant)); assert.equal(r[0].sector, "S1");
});
test("musiman: persentase naik per bulan dan jumlah sampel", () => {
  const t = [], adj = []; let p = 100; for (let y = 2021; y < 2026; y++) for (let m = 0; m < 12; m++) { t.push(Date.UTC(y, m, 15) / 1000); p *= m === 0 ? 1.05 : 0.99; adj.push(p); }
  const s = seasonality(t, adj); assert.equal(s[0].pUp, 1); assert.equal(s[1].pUp, 0); assert.ok(s[0].n >= 4);
});
test("posisi asing vs domestik saling meniadakan", () => {
  const b = balancePosition([{ date: "2026-01-05", rows: [{ close: 100, fBuy: 1000, fSell: 400 }, { close: 200, fBuy: 0, fSell: 100 }] }]);
  assert.equal(b[0].foreignNetVal, 60000 - 20000); assert.equal(b[0].foreignNetVal + b[0].domesticNetVal, 0);
});
test("korelasi Pearson dasar", () => { assert.ok(Math.abs(pearson([1, 2, 3, 4], [2, 4, 6, 8]) - 1) < 1e-9); });
import { brokerAction, dayTables, flowMatrix } from "../src/lib/stocks/brokerFlow.ts";
import { connectDots } from "../src/lib/stocks/connectDots.ts";
test("broker action: akumulasi terkonsentrasi = Big Acc, seimbang = Neutral", () => {
  const rows = [{ d: "2026-01-05", s: "A", b: "YU", bl: 1000, bv: 1e9, sl: 0, sv: 0 }, { d: "2026-01-05", s: "A", b: "XL", bl: 0, bv: 0, sl: 100, sv: 1e8 }];
  assert.equal(brokerAction(rows, "A").label, "Big Acc");
  const bal = [{ ...rows[0], bl: 500, sl: 0 }, { ...rows[1], sl: 500 }];
  assert.equal(brokerAction(bal, "A").label, "Neutral");
});
test("tabel harian dan aliran: nilai aliran menjumlah ke total net jual yang dialokasikan", () => {
  const rows = [
    { d: "2026-01-05", s: "A", b: "YU", bl: 10, bv: 1000, sl: 0, sv: 0, bf: 5, t: "F" },
    { d: "2026-01-05", s: "A", b: "XL", bl: 0, bv: 0, sl: 6, sv: 600 },
    { d: "2026-01-05", s: "A", b: "OD", bl: 0, bv: 0, sl: 4, sv: 400 },
  ];
  const t = dayTables(rows, "A", "2026-01-05"); assert.equal(t.buy[0].broker, "YU"); assert.equal(t.buy[0].freq, 5); assert.equal(t.buy[0].type, "F"); assert.equal(t.sell.length, 2);
  const m = flowMatrix(rows, "A", "2026-01-05"); assert.ok(Math.abs(m.links.reduce((a, l) => a + l.v, 0) - 1000) < 1e-6);
  assert.ok(Math.abs(m.links.find((l) => l.to === "XL").v - 600) < 1e-6);
});
test("jejak terhubung: titik selaras dan berlawanan dihitung, data sedikit = data kurang", () => {
  const f = simulateBrokerFeed("T", 90); const inv = inventoryByBroker(f.rows, "T", f.closes);
  const out = connectDots({ stock: "T", inv, action: { label: "Acc", score: 0.4 }, simulated: true, owners: { date: "2026-12-18", holders: [{ i: "PT A", s: "L", pct: 30, delta: 1000 }], foreignPct: 0 }, group: null, foreign: { net5: -500, net10: -900 }, signal: { label: "Akumulasi", reasons: ["x"] }, quant: { rank: 3, verdict: "belum terbukti", asOf: 1 } });
  assert.ok(out.align >= 3 && out.against >= 1); assert.ok(out.dots.every((d) => d.source));
  assert.equal(connectDots({ stock: "T", inv: null, action: null, simulated: false, owners: null, group: null, foreign: null, signal: null, quant: null }).verdict, "data kurang");
});
