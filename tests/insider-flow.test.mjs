import test from "node:test";
import assert from "node:assert/strict";
import { insiderFlow } from "../src/lib/stocks/insiderFlow.ts";
const px = new Map([["AAA", 1000], ["BBB", 500]]);
const R = (c, i, s, sh, psh) => ({ c, i, s, d: "", sh, pct: 6, psh, ppct: 5 });
test("aksi, nilai, dan agregasi per saham/pemegang", () => {
  const o = insiderFlow([R("AAA", "X", "A", 1_100_000, 1_000_000), R("AAA", "Y", "L", 2_000_000, 1_500_000), R("BBB", "X", "A", 900_000, 1_000_000), R("BBB", "Z", "L", 5, 0), R("CCC", "W", "L", 10, 5)], px);
  const a = o.byStock.find((s) => s.code === "AAA"); assert.equal(a.buyValue, 100_000 * 1000 + 500_000 * 1000); assert.equal(a.cluster, true);
  assert.equal(o.byStock.find((s) => s.code === "BBB").netValue, -100_000 * 500 + 5 * 500);
  assert.equal(o.events.find((e) => e.holder === "Z").action, "BARU"); assert.equal(o.totals.unpriced, 1);
  assert.equal(o.byHolder.find((h) => h.holder === "X").stocks.length, 2);
  assert.ok(Math.abs(o.totals.buy - o.totals.sell - o.totals.net) < 1e-6);
});
test("kesimpulan: dominan beli = condong menambah; kosong = tidak ada penilaian", () => {
  assert.match(insiderFlow([R("AAA", "X", "A", 2_000_000, 1_000_000)], px).conclusion.headline, /menambah/);
  assert.match(insiderFlow([R("AAA", "X", "A", 1_000_000, 2_000_000)], px).conclusion.headline, /mengurangi/);
  assert.match(insiderFlow([], px).conclusion.headline, /Belum ada/);
});
