import test from "node:test";
import assert from "node:assert/strict";
import { computeQuant, rsi, maxDrawdown, betaStats, histVar, sma, regimeOf, pivots } from "../src/lib/stocks/quant.ts";

const mk = (closes, t0 = 1_700_000_000) => ({
  t: closes.map((_, i) => t0 + i * 86400),
  close: closes,
  high: closes.map((c) => c * 1.01),
  low: closes.map((c) => c * 0.99),
  volume: closes.map(() => 1_000_000),
});
const grow = (n, g, p0 = 100) => Array.from({ length: n }, (_, i) => p0 * (1 + g) ** i);
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);

test("sma dan rsi", () => {
  assert.equal(sma([1, 2, 3, 4], 2), 3.5);
  assert.equal(sma([1], 2), null);
  assert.equal(rsi(grow(40, 0.01)), 100);
  near(rsi(Array.from({ length: 40 }, () => 10)), 50);
  assert.ok(rsi(grow(40, -0.01)) < 1);
});

test("drawdown dihitung dari puncak", () => {
  const d = maxDrawdown([100, 120, 60, 90]);
  near(d.max, -0.5);
  near(d.current, 90 / 120 - 1);
});

test("beta: saham = 2x indeks => beta 2, korelasi 1, alpha 0", () => {
  const m = Array.from({ length: 200 }, (_, i) => 0.001 * Math.sin(i / 3) + 0.0005 * Math.cos(i));
  const r = m.map((x) => 2 * x);
  const b = betaStats(r, m);
  near(b.beta, 2, 1e-9);
  near(b.corr, 1, 1e-9);
  near(b.alphaAnn, 0, 1e-9);
  assert.equal(betaStats(r.slice(0, 30), m.slice(0, 30)), null);
});

test("VaR historis 95%", () => {
  const r = Array.from({ length: 100 }, (_, i) => (i - 50) / 1000); // -5%..+4.9%
  const v = histVar(r);
  near(v.var, -0.046, 1e-9); // indeks floor(0.05*100)-1 = 4 => -0.046
  assert.ok(v.cvar <= v.var);
  assert.equal(histVar(r.slice(0, 10)), null);
});

test("rezim tren", () => {
  assert.equal(regimeOf(120, 100, 90), "Uptrend kuat");
  assert.equal(regimeOf(102, 100, 90), "Uptrend");
  assert.equal(regimeOf(80, 100, 110), "Downtrend kuat");
  assert.equal(regimeOf(100, 95, 100), "Sideways");
  assert.equal(regimeOf(100, null, 90), "Data kurang");
});

test("pivot menemukan swing low/high", () => {
  const c = [10, 9, 8, 7, 6, 5, 6, 7, 8, 9, 10, 9, 8, 7, 6, 7, 8, 9, 10, 11, 12];
  const b = { t: c.map((_, i) => i), close: c, high: c, low: c, volume: c.map(() => 1) };
  const p = pivots(b, 3, 100);
  assert.ok(p.supports.includes(5));
  assert.ok(p.resistances.includes(10));
});

test("computeQuant pada deret naik 1%/hari", () => {
  const c = grow(300, 0.01);
  const q = computeQuant(mk(c), null);
  near(q.ret.d1, 0.01);
  near(q.ret.m1, 1.01 ** 21 - 1, 1e-9);
  near(q.ret.y1, 1.01 ** 252 - 1, 1e-6);
  near(q.maxDD, 0);
  near(q.volAnn, 0, 1e-9);
  assert.equal(q.regime, "Uptrend kuat");
  assert.equal(q.beta, null);
  assert.ok(q.notes.some((n) => /IHSG/.test(n)));
  assert.ok(q.score.total >= 70, `skor ${q.score.total}`);
  assert.equal(q.score.parts.length, 4);
  near(q.avgValue20, c.slice(-20).reduce((a, x) => a + x * 1e6, 0) / 20, 1);
});

test("computeQuant pada deret turun: skor rendah dan drawdown", () => {
  const q = computeQuant(mk(grow(300, -0.005)), null);
  assert.ok(q.maxDD < -0.7);
  assert.ok(["Downtrend", "Downtrend kuat"].includes(q.regime));
  assert.ok(q.score.total < 45, `skor ${q.score.total}`);
});

test("computeQuant dengan IHSG: beta mendekati 2", () => {
  const n = 300;
  const mr = Array.from({ length: n - 1 }, (_, i) => 0.01 * Math.sin(i / 2) + 0.004 * Math.cos(i * 1.3));
  const idx = [100];
  const stk = [50];
  mr.forEach((r) => { idx.push(idx.at(-1) * (1 + r)); stk.push(stk.at(-1) * (1 + 2 * r)); });
  const st = mk(stk);
  const q = computeQuant(st, { t: st.t, close: idx });
  near(q.beta, 2, 1e-6);
  assert.ok(q.corr > 0.999);
});

test("data terlalu pendek", () => {
  assert.equal(computeQuant(mk(grow(10, 0.01)), null), null);
  const q = computeQuant(mk(grow(100, 0.01)), null);
  assert.equal(q.score, null);
  assert.equal(q.sma200, null);
});
