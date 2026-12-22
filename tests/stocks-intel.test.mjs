import test from "node:test";
import assert from "node:assert/strict";
import { detectAnomalies, robustZ } from "../src/lib/stocks/anomaly.ts";
import { baseFromRows, simulate, tornado, ZERO_EXPOSURE, NO_SHOCK } from "../src/lib/stocks/scenario.ts";
import { propagate, sharedOwners } from "../src/lib/stocks/linkage.ts";

const q = (i) => { const y = 2022 + Math.floor(i / 4); return `${y}-${["03", "06", "09", "12"][i % 4]}-30`; };
const rows = (f, n = 12) => Array.from({ length: n }, (_, i) => ({ date: q(i), v: f(i) }));

test("robustZ: pencilan jelas, riwayat datar tidak dihitung", () => {
  assert.ok(robustZ([1, 1.1, 0.9, 1.05, 0.95, 1], 3) > 3.5);
  assert.equal(robustZ([1, 1, 1, 1, 1], 3), null);
});
test("anomali: laba naik tapi kas turun, ekuitas negatif", () => {
  const r = detectAnomalies(rows((i) => ({ rev: 1000, gp: 300, op: 200, ni: i >= 8 ? 200 : 100, cfo: i >= 8 ? 20 : 100, fcf: 50, assets: 5000, liab: 2000, equity: 3000, cash: 500, debt: 800 })));
  assert.ok(r.items.some((x) => x.id === "div"));
  assert.ok(!r.items.some((x) => x.id === "eq"));
  const neg = detectAnomalies(rows(() => ({ rev: 1, gp: 1, op: 1, ni: 1, cfo: 1, fcf: 1, assets: 10, liab: 20, equity: -10, cash: 1, debt: 1 })));
  assert.ok(neg.items.some((x) => x.id === "eq" && x.level === "bad"));
});
test("anomali: laporan sehat bersih dan data kurang diakui", () => {
  const ok = detectAnomalies(rows((i) => ({ rev: 1000 + (i % 3) * 10, gp: 300 + (i % 2) * 5, op: 200, ni: 120 + (i % 2) * 3, cfo: 150, fcf: 80, assets: 5000, liab: 2000, equity: 3000, cash: 500, debt: 800 })));
  assert.equal(ok.items.length, 0);
  assert.equal(ok.verdict, "Bersih");
  assert.equal(detectAnomalies(rows(() => ({ rev: 1 }), 3)).verdict, "Data kurang");
});
const base = { rev: 1000, op: 200, ni: 120, debt: 500 };
test("skenario: tanpa guncangan nol, kurs naik untung eksportir", () => {
  const e = { ...ZERO_EXPOSURE, usdRev: 0.8, usdCost: 0.2 };
  assert.equal(simulate(base, e, NO_SHOCK).dNi, 0);
  const r = simulate(base, e, { ...NO_SHOCK, fx: 10 });
  assert.ok(r.dNi > 0);
  assert.ok(Math.abs(r.dOp - (1000 * 0.8 * 0.1 - 800 * 0.2 * 0.1)) < 1e-9);
});
test("skenario: bunga naik merugikan utang mengambang; revaluasi utang USD", () => {
  const r = simulate(base, { ...ZERO_EXPOSURE, floatDebt: 1 }, { ...NO_SHOCK, rateBps: 100 });
  assert.ok(Math.abs(r.dInterest - 5) < 1e-9);
  assert.ok(Math.abs(r.dNi + 5 * 0.78) < 1e-9);
  assert.ok(simulate(base, { ...ZERO_EXPOSURE, usdDebt: 1 }, { ...NO_SHOCK, fx: 10 }).revaluation < 0);
  assert.equal(tornado(base, ZERO_EXPOSURE, { fx: 5, rateBps: 50, comm: 10, volume: -5 }).length, 4);
});
test("baseFromRows jumlahkan 4 kuartal terakhir", () => {
  const b = baseFromRows(rows((i) => ({ rev: 100, op: 20, ni: 10, debt: 50 + i }), 6));
  assert.deepEqual([b.rev, b.op, b.ni, b.debt], [400, 80, 40, 55]);
  assert.equal(baseFromRows(rows(() => ({ rev: 1 }), 3)), null);
});
test("perambatan guncangan: pelanggan searah, pemasok berlawanan, dua lompatan, tanpa siklus", () => {
  const rels = [{ from: "AAAA", to: "BBBB", kind: "pelanggan", w: 0.5 }, { from: "BBBB", to: "CCCC", kind: "pemasok", w: 0.4 }, { from: "CCCC", to: "AAAA", kind: "pelanggan", w: 1 }];
  const r = propagate(rels, "AAAA", -10);
  assert.deepEqual(r.map((x) => [x.code, +x.pct.toFixed(2), x.hops]), [["BBBB", -5, 1], ["CCCC", 2, 2]]);
});
test("pemilik bersama sebagai kandidat", () => {
  const row = (c, inv, pct) => ({ c, iss: `${c} Tbk`, inv, type: "CP", lf: "L", nat: "", dom: "", sl: 1, sc: 0, tot: 1, pct });
  const s = { date: "2026-02-27", rows: [row("AAAA", "PT Induk", 30), row("BBBB", "PT INDUK TBK", 40), row("CCCC", "Lain", 50)] };
  assert.deepEqual(sharedOwners(s, "AAAA").map((x) => x.code), ["BBBB"]);
});
