import test from "node:test";
import assert from "node:assert/strict";
import { flowChain } from "../src/lib/stocks/flowChain.ts";
const mk = (n, f) => Array.from({ length: n }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, "0")}`, rows: [f(i)] }));
const base = { code: "AAAA", prev: 1000, close: 1000, volume: 1e7, value: 1e10, freq: 1000, fBuy: 5e6, fSell: 5e6 };
test("asing beli konsisten = ASING MASUK dan dompet net positif", () => {
  const o = flowChain(mk(12, () => ({ ...base, fBuy: 9e6, fSell: 1e6 })));
  assert.ok(o.events.some((e) => e.kind === "ASING MASUK")); assert.equal(o.inflow[0].code, "AAAA"); assert.equal(o.conclusion.stance, "masuk");
});
test("arus seimbang = tanpa event asing", () => {
  const o = flowChain(mk(12, () => base)); assert.equal(o.events.filter((e) => e.kind.startsWith("ASING")).length, 0); assert.equal(o.conclusion.stance, "seimbang");
});
test("penyerapan: volume besar harga diam; blok: ukuran transaksi melonjak", () => {
  const o = flowChain(mk(25, (i) => (i === 24 ? { ...base, volume: 4e7, value: 4e10, freq: 500 } : base)), 5);
  assert.ok(o.events.some((e) => e.kind === "PENYERAPAN")); assert.ok(o.events.some((e) => e.kind === "TRANSAKSI BLOK"));
});
test("riwayat kurang = data kurang", () => { assert.equal(flowChain(mk(3, () => base)).conclusion.stance, "data kurang"); });
test("jendela 100 hari memakai seluruh riwayat dan menghitung hari masuk dari 100", () => {
  const days = Array.from({ length: 100 }, (_, i) => ({ date: new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString().slice(0, 10), rows: [{ ...base, fBuy: i % 4 === 0 ? 1e6 : 9e6, fSell: i % 4 === 0 ? 9e6 : 1e6 }] }));
  const o = flowChain(days, 100);
  assert.equal(o.market.length, 100); assert.equal(o.dates.length, 100);
  assert.match(o.conclusion.detail[0], /75 dari 100 hari/);
  assert.equal(flowChain(days).market.length, 10);
});
