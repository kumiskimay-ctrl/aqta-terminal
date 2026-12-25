import test from "node:test";
import assert from "node:assert/strict";
import { ercWeights, minVarWeights, shrunkCov, weightsFor, runAllocation, portfolioReport, pairedSharpeDiff, alignStreams } from "../src/server/quant/portfolio.ts";
import { rng } from "../src/server/quant/math.ts";

const mk = (seed, n, mu, sd) => { const R = rng(seed); return Array.from({ length: n }, () => mu + sd * R.gauss()); };

test("ERC: kontribusi risiko setara pada matriks diagonal berbeda varians", () => {
  const C = [[0.04, 0, 0], [0, 0.01, 0], [0, 0, 0.0025]];
  const w = ercWeights(C);
  const rc = w.map((x, i) => x * x * C[i][i]);
  assert.ok(Math.max(...rc) / Math.min(...rc) < 1.001);
  assert.ok(w[2] > w[1] && w[1] > w[0]);
});
test("varians minimum long-only: tanpa bobot negatif, jumlah 1", () => {
  const C = [[0.04, 0.03, 0], [0.03, 0.04, 0], [0, 0, 0.05]];
  const w = minVarWeights(C);
  assert.ok(w.every((x) => x >= -1e-12));
  assert.ok(Math.abs(w.reduce((a, b) => a + b, 0) - 1) < 1e-9);
});
test("bobot tidak memakai bar yang sama (causal): mengubah return bar k tidak mengubah bobot pada k", () => {
  const a = mk(1, 400, 0.001, 0.01), b = mk(2, 400, 0.001, 0.02);
  const inp = { names: ["a", "b"], t: a.map((_, i) => i), r: [a, b] };
  const o = { lookback: 90, rebalance: 30, costBps: 0, ppy: 365 };
  const r1 = runAllocation(inp, "erc", o);
  const b2 = [...b]; b2[200] = 0.5;
  const r2 = runAllocation({ ...inp, r: [a, b2] }, "erc", o);
  // return bar 200 boleh berbeda, tetapi semua bar sebelum 200 identik
  for (let k = 0; k < 200; k++) assert.equal(r1.r[k], r2.r[k]);
});
test("biaya rebalance mengurangi return", () => {
  const a = mk(3, 500, 0.001, 0.01), b = mk(4, 500, 0.001, 0.03);
  const inp = { names: ["a", "b"], t: a.map((_, i) => i), r: [a, b] };
  const z = runAllocation(inp, "invvol", { lookback: 90, rebalance: 10, costBps: 0, ppy: 365 });
  const c = runAllocation(inp, "invvol", { lookback: 90, rebalance: 10, costBps: 50, ppy: 365 });
  assert.ok(c.r.reduce((s, x) => s + x, 0) < z.r.reduce((s, x) => s + x, 0));
  assert.ok(c.costDragPerYear > 0);
});
test("noise murni tanpa edge: vonis bukan 'terbukti'", () => {
  const streams = [1, 2, 3, 4].map((s) => mk(s, 900, 0, 0.01));
  const rep = portfolioReport({ names: ["a", "b", "c", "d"], t: streams[0].map((_, i) => i * 86400000), r: streams });
  assert.notEqual(rep.verdict.level, "terbukti");
});
test("komponen ber-edge dan tak berkorelasi: gabungan terbukti, dan drop-one menunjukkan kontribusi", () => {
  const streams = [11, 12, 13].map((s) => mk(s, 1200, 0.0012, 0.01));
  const rep = portfolioReport({ names: ["x", "y", "z"], t: streams[0].map((_, i) => i * 86400000), r: streams });
  assert.equal(rep.verdict.level, "terbukti");
  assert.ok(rep.diversificationRatio > 1.3);
  assert.ok(rep.dropOne.every((d) => d.dSharpe < 0.2));
  assert.ok(rep.methods.length === 4 && rep.methods[0].vsEqual === null);
});
test("selisih Sharpe berpasangan: deret identik → selisih 0 dan CI mencakup 0", () => {
  const a = mk(5, 600, 0.001, 0.01);
  const d = pairedSharpeDiff(a, a, 365, 200);
  assert.equal(d.diff, 0);
  assert.ok(d.ci[0] <= 0 && d.ci[1] >= 0);
});
test("alignStreams memakai irisan waktu", () => {
  const al = alignStreams([{ name: "a", t: [1, 2, 3, 4], r: [1, 2, 3, 4] }, { name: "b", t: [2, 3, 4, 5], r: [20, 30, 40, 50] }]);
  assert.deepEqual(al.t, [2, 3, 4]);
  assert.deepEqual(al.r, [[2, 3, 4], [20, 30, 40]]);
});
test("data kurang → vonis data-kurang, bukan angka palsu", () => {
  const rep = portfolioReport({ names: ["a", "b"], t: [0, 1, 2], r: [[0, 0.1, 0], [0, 0, 0.1]] });
  assert.equal(rep.verdict.level, "data-kurang");
});
