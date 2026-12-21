import test from "node:test";
import assert from "node:assert/strict";
import { averageDown, lotsForTarget, rightsIssue, recoveryFromLoss, recoveryFromPrices, dividendSim, allocate } from "../src/lib/stocks/calc.ts";
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);

test("average down", () => {
  const r = averageDown({ lots0: 10, price0: 1000, lots1: 10, price1: 800, last: 900 });
  assert.equal(r.lots, 20); near(r.avg, 900); near(r.plPct, 0); near(r.cost, 1_800_000);
  near(averageDown({ lots0: 10, price0: 1000, lots1: 10, price1: 800, fee: 1 }).cost, 1_000_000 + 808_000);
  assert.equal(averageDown({ lots0: 0, price0: 1000, lots1: 0, price1: 800 }), null);
  assert.equal(averageDown({ lots0: 1, price0: -1, lots1: 1, price1: 1 }), null);
});
test("lot untuk target rata-rata", () => {
  assert.equal(lotsForTarget(10, 1000, 800, 900), 10);
  const n = lotsForTarget(10, 1000, 700, 850); const avg = (10 * 1000 + n * 700) / (10 + n); assert.ok(avg <= 850);
  assert.equal(lotsForTarget(10, 1000, 800, 700), null);
  assert.equal(lotsForTarget(10, 1000, 800, 1100), null);
});
test("rights issue", () => {
  const r = rightsIssue({ price: 1000, old: 4, neu: 1, exercise: 500, shares: 40000, avg: 1000 });
  near(r.terp, 900); near(r.rightValue, 100); assert.equal(r.newShares, 10000); near(r.payment, 5_000_000);
  near(r.dilutionPct, -10); near(r.newAvg, (40_000_000 + 5_000_000) / 50000); near(r.plAtTerp, 0);
  assert.equal(rightsIssue({ price: 1000, old: 0, neu: 1, exercise: 1, shares: 1 }), null);
});
test("recovery", () => {
  near(recoveryFromLoss(50), 100); near(recoveryFromLoss(20), 25);
  assert.equal(recoveryFromLoss(100), null); assert.equal(recoveryFromLoss(0), null);
  const r = recoveryFromPrices(1000, 800); near(r.lossPct, 20); near(r.gainPct, 25);
});
test("dividen bola salju", () => {
  const a = dividendSim({ lots: 100, price: 1000, dps: 100, years: 3, divGrowth: 0, priceGrowth: 0, tax: 10, reinvest: false });
  near(a.rows[0].gross, 1_000_000); near(a.rows[0].net, 900_000); near(a.totalNet, 2_700_000); assert.equal(a.rows[0].shares, 10000);
  const b = dividendSim({ lots: 100, price: 1000, dps: 100, years: 2, divGrowth: 0, priceGrowth: 0, tax: 0, reinvest: true });
  assert.equal(b.rows[0].lotsFromDiv, 10); assert.equal(b.rows[1].shares, 11000 + 1100); assert.equal(b.firstLotYear, 1);
  const c = dividendSim({ lots: 1, price: 1000, dps: 10, years: 3, divGrowth: 0, priceGrowth: 0, tax: 0, reinvest: true });
  assert.equal(c.firstLotYear, null);
  assert.equal(dividendSim({ lots: 1, price: 1000, dps: 10, years: 0, divGrowth: 0, priceGrowth: 0, tax: 0, reinvest: true }), null);
});
test("alokasi dana", () => {
  const r = allocate({ capital: 10_000_000, items: [{ name: "A", weight: 50, price: 1000 }, { name: "B", weight: 30 }, { name: "C", weight: 20, price: 3333 }] });
  near(r.rows[0].amount, 5_000_000); assert.equal(r.rows[0].lots, 50); near(r.rows[0].left, 0);
  assert.equal(r.rows[1].lots, null); near(r.rows[2].amount, 2_000_000); assert.equal(r.rows[2].lots, 6);
  near(r.leftover, 2_000_000 - 6 * 3333 * 100);
  const n = allocate({ capital: 100, items: [{ name: "x", weight: 1 }, { name: "y", weight: 3 }] }); near(n.rows[1].amount, 75);
  assert.equal(allocate({ capital: 0, items: [{ name: "x", weight: 1 }] }), null);
});
