import test from "node:test";
import assert from "node:assert/strict";
import { buildPanel } from "../src/lib/stocks/factorLab.ts";
import { runComposite, ercWeights, minVarWeights } from "../src/lib/stocks/compositeLab.ts";

function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
function make(n, days, drift) {
  const r = rng(21), t0 = 1_600_000_000;
  return Array.from({ length: n }, (_, k) => {
    const mu = drift ? (r() - 0.5) * 0.006 : 0; let p = 1000; const t = [], c = [], vol = [];
    for (let i = 0; i < days; i++) { p *= 1 + mu + gauss(r) * 0.02; t.push(t0 + i * 86400); c.push(p); vol.push(1e7 * (1 + r())); }
    return { code: "S" + String(k).padStart(3, "0"), sector: k % 5 ? "A" : "B", t, c, adj: c, vol };
  });
}
test("bobot ERC dan minimum varians: jumlah 1, tidak negatif", () => {
  const C = [[0.04, 0.01, 0], [0.01, 0.09, 0.02], [0, 0.02, 0.16]];
  for (const w of [ercWeights(C), minVarWeights(C)]) { assert.ok(Math.abs(w.reduce((a, b) => a + b, 0) - 1) < 1e-6); assert.ok(w.every((x) => x >= 0)); }
  const e = ercWeights(C); assert.ok(e[0] > e[1] && e[1] > e[2]); // aset lebih tenang mendapat bobot lebih besar
});
test("jalan acak: komposit tidak dinyatakan indikasi kuat", () => {
  const r = runComposite(buildPanel(make(80, 1700, false)), { trialsTotal: 7 });
  assert.notEqual(r.verdict.label, "indikasi kuat");
  assert.ok(r.curve.equal.length > 20 && r.curve.bench.length === r.curve.equal.length);
});
test("drift persisten: strategi aktif dan mengalahkan universe luar-sampel; picks dan portofolio terisi", () => {
  const r = runComposite(buildPanel(make(80, 1700, true)), { trialsTotal: 7 });
  assert.ok(r.active.n >= 10, `aktif ${r.active.n}`);
  assert.ok(r.perf.equal.oos.excessAnn > 0, `excess ${r.perf.equal.oos.excessAnn}`);
  assert.ok(r.picks.length >= 10 && r.portfolios.length === 4);
  assert.ok(Math.abs(r.portfolios[2].w.reduce((a, b) => a + b.w, 0) - 1) < 1e-6);
});
test("monitor peluruhan terisi dengan status valid", () => {
  const r = runComposite(buildPanel(make(60, 1700, true)), { trialsTotal: 7 });
  assert.ok(["HEALTHY", "WATCH", "DECAYING", "INVALIDATED", "DATA KURANG"].includes(r.decay.status));
});
