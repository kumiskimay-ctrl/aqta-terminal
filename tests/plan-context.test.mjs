import { test } from "node:test";
import assert from "node:assert/strict";
import { avgValue, stockFast } from "../src/server/planContext.ts";

const row = (code, o = {}) => ({ code, name: code, sector: "Bank", pe: 10, pb: 1, dy: 2, rvol: 1, m1: 0, ch: 0, ...o });
const idx = [...Array.from({ length: 6 }, (_, i) => row("S" + i, { pe: 10, pb: 1 })), row("MURA", { pe: 5, pb: 0.5 }), row("MAHAL", { pe: 30, pb: 3 }), row("RUGI", { pe: -4 })];

test("avgValue: tanpa data volume bukan berarti tidak likuid", () => {
  assert.equal(avgValue([{ c: 100, v: 0 }, { c: 100, v: 0 }]), null);
  assert.equal(avgValue([{ c: 100, v: 10 }, { c: 200, v: 10 }]), 1500);
});

test("stockFast: likuiditas sangat tipis memicu veto, null tidak", () => {
  assert.equal(stockFast("MURA", idx, null, 1e8, false).vetoes.length, 1);
  assert.equal(stockFast("MURA", idx, null, null, false).vetoes.length, 0);
  assert.equal(stockFast("MURA", idx, null, 5e9, false).vetoes.length, 0);
});

test("stockFast: valuasi murah positif, mahal negatif, rugi negatif", () => {
  const v = (c) => stockFast(c, idx, null, 5e9, true).tilts.find((t) => t.key === "valuasi")?.score;
  assert.ok(v("MURA") > 0);
  assert.ok(v("MAHAL") < 0);
  assert.ok(v("RUGI") < 0);
  assert.equal(stockFast("MURA", idx, null, 5e9, false).tilts.find((t) => t.key === "valuasi"), undefined);
});

test("stockFast: free float tipis jadi peringatan", () => {
  const b = { pct20: 0.1, foreignLot20: 100, movers: [], hold: { floatPct: 12 }, daysToAbsorb: 3 };
  const c = stockFast("MURA", idx, b, 5e9, false);
  assert.ok(c.notes.some((n) => n.tone === "warn" && /tipis/.test(n.text)));
  assert.ok(c.tilts.some((t) => t.key === "arus" && t.score > 0));
});

import { fundTilts, mergeTilts, coinLong } from "../src/server/planContext.ts";

test("fundTilts: pertumbuhan dan kualitas bagus menghasilkan tilt positif", () => {
  const r = fundTilts({ revGrowth: 18, epsGrowth: 25, roe: 20, netMargin: 15, debtToEquity: 0.4, netIncome: 1e11, cfo: 1.2e11 }, "Consumer", 3);
  assert.ok(r.tilts.find((t) => t.key === "growth").score > 0.5);
  assert.ok(r.tilts.find((t) => t.key === "kualitas").score > 0.5);
  assert.ok(r.notes.some((n) => n.tone === "good"));
  assert.equal(r.vetoes.length, 0);
});

test("fundTilts: rugi dan kas negatif memicu peringatan dan veto jangka panjang saja", () => {
  const r = fundTilts({ revGrowth: -12, epsGrowth: -80, roe: -5, netMargin: -6, netIncome: -5e10, fcf: -2e10, debtToEquity: 3 }, "Industrials", 0);
  assert.ok(r.tilts.find((t) => t.key === "growth").score < 0);
  assert.ok(r.tilts.find((t) => t.key === "kualitas").score < -0.5);
  assert.deepEqual(r.vetoes[0].styles, ["panjang"]);
  assert.ok(r.notes.some((n) => n.tone === "warn" && /Rugi bersih/.test(n.text)));
});

test("fundTilts: bank tidak dihukum karena utang tinggi dan tanpa arus kas operasi", () => {
  const r = fundTilts({ revGrowth: 8, roe: 19, netMargin: 35, debtToEquity: 6, netIncome: 5e12, cfo: -1e12 }, "Finance", 3.5);
  assert.ok(r.tilts.find((t) => t.key === "kualitas").score > 0.5);
  assert.ok(!r.notes.some((n) => /Utang tinggi|Laba tidak/.test(n.text)));
});

test("mergeTilts: yang belakangan menimpa kunci sama", () => {
  const m = mergeTilts([{ key: "growth", label: "a", score: 1, weight: 1, note: "", group: "x" }], [{ key: "growth", label: "b", score: -1, weight: 1, note: "", group: "x" }]);
  assert.equal(m.length, 1); assert.equal(m[0].label, "b");
});

test("coinLong: koin besar rilis token sedikit lebih baik dari koin kecil dengan dilusi besar", () => {
  const rows = [
    { id: "bitcoin", symbol: "btc", rank: 1, mcap: 2e12, fdv: 2.1e12, ch1y: 30, athChange: -20, volume: 3e10 },
    { id: "eth", symbol: "eth", rank: 2, mcap: 4e11, fdv: 4e11, ch1y: 60, athChange: -35, volume: 2e10 },
    { id: "kecil", symbol: "kcl", rank: 250, mcap: 3e8, fdv: 3e9, ch1y: -40, athChange: -90, volume: 1e6 },
  ];
  const sc = (s) => coinLong(s, rows).tilts.reduce((a, t) => a + t.score * t.weight, 0);
  assert.ok(sc("ETH") > sc("KCL"));
  const k = coinLong("KCL", rows);
  assert.ok(k.notes.some((n) => /di bawah puncak/.test(n.text) && n.tone === "warn"));
  assert.ok(k.notes.some((n) => /Perputaran harian/.test(n.text)));
  assert.equal(coinLong("XYZ", rows).facts, null);
});
