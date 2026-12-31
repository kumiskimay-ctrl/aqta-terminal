import test from "node:test";
import assert from "node:assert/strict";
import { buildPanel, runFactorLab, spearman, ranks, normCdf } from "../src/lib/stocks/factorLab.ts";

function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
function make(n, days, drift) {
  const r = rng(11);
  const t0 = 1_600_000_000;
  return Array.from({ length: n }, (_, k) => {
    const mu = drift ? (r() - 0.5) * 0.004 : 0; // drift persisten per saham = momentum nyata
    let p = 1000; const t = [], c = [], adj = [], vol = [];
    for (let i = 0; i < days; i++) { p *= 1 + mu + gauss(r) * 0.02; t.push(t0 + i * 86400); c.push(p); adj.push(p); vol.push(1e6 * (1 + r())); }
    return { code: "S" + String(k).padStart(3, "0"), sector: k % 4 ? "A" : "B", t, c, adj, vol };
  });
}

test("spearman dan peringkat dasar", () => {
  assert.deepEqual(ranks([10, 20, 20, 30]), [1, 2.5, 2.5, 4]);
  assert.equal(spearman([1, 2, 3, 4], [10, 20, 30, 40]), 1);
  assert.equal(spearman([1, 2, 3, 4], [4, 3, 2, 1]), -1);
  assert.ok(Math.abs(normCdf(1.96) - 0.975) < 1e-3);
});

test("jalan acak murni: tidak ada faktor yang dinyatakan HEALTHY", () => {
  const res = runFactorLab(buildPanel(make(80, 1500, false)), undefined, { trialsTotal: 6 });
  for (const f of res.factors) assert.notEqual(f.status, "HEALTHY", `${f.id} palsu positif`);
  assert.ok(Math.abs(res.factors.find((f) => f.id === "mom6_1").full.mean) < 0.08);
});

test("drift persisten: momentum terdeteksi dengan IC positif dan luar-sampel searah", () => {
  const res = runFactorLab(buildPanel(make(80, 1500, true)), undefined, { trialsTotal: 6 });
  const m = res.factors.find((f) => f.id === "mom6_1");
  assert.ok(m.full.mean > 0.05 && m.full.t > 3, `IC ${m.full.mean} t ${m.full.t}`);
  assert.ok(m.outSample.mean > 0);
  assert.equal(m.status, "HEALTHY");
  assert.ok(m.quantiles[4] > m.quantiles[0]);
});

test("tanpa look-ahead: faktor memakai data ≤ t (mengubah masa depan tidak mengubah nilai faktor)", async () => {
  const { factorValue } = await import("../src/lib/stocks/factorLab.ts");
  const px = make(40, 600, true);
  const P1 = buildPanel(px);
  const i = 400;
  const before = factorValue("mom12_1", P1, 3, i);
  const px2 = px.map((p) => ({ ...p, adj: p.adj.map((x, j) => (j > i ? x * 7 : x)), c: p.c.map((x, j) => (j > i ? x * 7 : x)) }));
  assert.equal(factorValue("mom12_1", buildPanel(px2), 3, i), before);
});

import { pickDirection } from "../src/lib/stocks/factorLab.ts";
test("arah faktor ditentukan dari dalam-sampel, bukan seluruh sampel", () => {
  // IC dalam-sampel +0,03 lalu luar-sampel sangat negatif: rata-rata penuh negatif, tetapi arah tetap +1
  assert.equal(pickDirection(0.03, -0.02), 1);
  assert.equal(pickDirection(-0.03, 0.02), -1);
  // dalam-sampel tak terdefinisi: jatuh ke seluruh sampel
  assert.equal(pickDirection(NaN, -0.01), -1);
});
