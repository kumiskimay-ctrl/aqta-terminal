import test from "node:test";
import assert from "node:assert/strict";
import { computeMoneyFlow } from "@/lib/stocks/moneyFlow";

const mk = (n, f) => {
  const b = { t: [], close: [], high: [], low: [], volume: [] };
  for (let i = 0; i < n; i++) { const { c, h, l, v } = f(i); b.t.push(i); b.close.push(c); b.high.push(h); b.low.push(l); b.volume.push(v); }
  return b;
};
test("naik dengan penutupan di atas rentang = akumulasi", () => {
  const r = computeMoneyFlow(mk(60, (i) => ({ c: 100 + i, h: 100.1 + i, l: 99 + i, v: 1000 })));
  assert.equal(r.verdict, "Akumulasi");
  assert.ok(r.cmf20 > 0.1);
});
test("turun dengan penutupan di bawah rentang = distribusi", () => {
  const r = computeMoneyFlow(mk(60, (i) => ({ c: 200 - i, h: 201 - i, l: 199 - i, v: 1000 })));
  assert.equal(r.verdict, "Distribusi");
});
test("data kurang atau volume nol = null", () => {
  assert.equal(computeMoneyFlow(mk(20, () => ({ c: 1, h: 1, l: 1, v: 1 }))), null);
  assert.equal(computeMoneyFlow(mk(60, () => ({ c: 1, h: 1, l: 1, v: 0 }))), null);
});
