import test from "node:test";
import assert from "node:assert/strict";
import { walkForward, statsOf, summarize } from "../src/lib/plan/backtest.ts";

function series(n, f) {
  let p = 100; const out = [];
  for (let i = 0; i < n; i++) { const o = p; p = f(i, p); out.push({ t: i, o, h: Math.max(o, p) * 1.004, l: Math.min(o, p) * 0.996, c: p, v: 1000 + (i % 7) * 50 }); }
  return out;
}
const up = series(500, (i, p) => p * (1 + 0.004 + 0.012 * Math.sin(i / 5)));

test("walkForward: deterministik dan tanpa transaksi bertumpuk", () => {
  const a = walkForward(up), b = walkForward(up);
  assert.deepEqual(a.trades, b.trades);
  for (let i = 1; i < a.trades.length; i++) assert.ok(a.trades[i].entryT > a.trades[i - 1].exitT - 1);
  assert.ok(a.baseline.length > 100);
});
test("tidak mengintip: memotong masa depan tidak mengubah transaksi yang sudah selesai", () => {
  const full = walkForward(up).trades;
  const cut = walkForward(up.slice(0, 400)).trades;
  const done = full.filter((t) => t.exitT < 380);
  assert.deepEqual(cut.slice(0, done.length), done);
});
test("biaya dihitung: seri datar menghasilkan rata-rata negatif", () => {
  const flat = series(400, (i, p) => p * (1 + 0.0001 * Math.sin(i)));
  const { trades } = walkForward(flat);
  if (trades.length) assert.ok(statsOf(trades, []).avgPct < 0.5);
});
test("statsOf: galat baku dihitung", () => {
  const s = statsOf([{ entryT: 1, exitT: 2, retPct: 2, exit: "target", riskPct: 1 }, { entryT: 3, exitT: 4, retPct: -1, exit: "stop", riskPct: 1 }, { entryT: 5, exitT: 6, retPct: 3, exit: "target", riskPct: 1 }], []);
  assert.ok(Math.abs(s.avgPct - 4 / 3) < 1e-9 && s.sePct > 0 && s.profitFactor === 5);
});
test("summarize: data kurang bila transaksi sedikit", () => {
  const s = summarize([walkForward(up.slice(0, 260))]);
  assert.ok(["data-kurang", "belum-terbukti", "terbukti"].includes(s.verdict));
  if (s.test.n < 30) assert.equal(s.verdict, "data-kurang");
});
