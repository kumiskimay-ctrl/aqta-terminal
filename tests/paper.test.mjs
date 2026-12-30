import test from "node:test";
import assert from "node:assert/strict";
import { mergeAcct, cleanAcct, liqPrice, px, historyStats, DEFAULT_ACCT } from "../src/lib/paper.ts";

const h = (id, pnl = 1) => ({ id, coin: "BTC", side: "LONG", entry: 1, exit: 2, pnl, margin: 100, lev: 5, reason: "x", t: id, tClose: id });

test("merge: riwayat tidak pernah hilang", () => {
  const a = { ...DEFAULT_ACCT, history: [h(1), h(2)], rev: 5 };
  const b = { ...DEFAULT_ACCT, history: [h(3)], rev: 9 };
  const m = mergeAcct(a, b);
  assert.deepEqual(m.history.map((x) => x.id).sort(), [1, 2, 3]);
  assert.equal(mergeAcct(a, { ...DEFAULT_ACCT, history: [] }).history.length, 2);
});

test("cleanAcct menolak sampah dan menjaga entri valid", () => {
  assert.equal(cleanAcct(null), null);
  const c = cleanAcct({ ...DEFAULT_ACCT, history: [h(1), { bad: true }] });
  assert.equal(c?.history.length, 1);
});

test("px tidak menampilkan 0 untuk harga sangat kecil", () => {
  assert.notEqual(px(0.0000123), "0");
  assert.ok(!/e-/.test(px(0.0000123)));
  assert.ok(px(65000).includes("65"));
});

test("harga likuidasi dan statistik", () => {
  const p = { id: 1, coin: "BTC", side: "LONG", qty: 1, entry: 100, lev: 5, margin: 20, feeOpen: 0, sl: null, tp: null, t: 1 };
  assert.ok(liqPrice(p) < 100);
  assert.ok(liqPrice({ ...p, side: "SHORT" }) > 100);
  const s = historyStats([h(1, 10), h(2, -5)]);
  assert.equal(s.n, 2);
  assert.equal(s.winRate, 50);
});
