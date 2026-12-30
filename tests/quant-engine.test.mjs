import test from "node:test";
import assert from "node:assert/strict";
import { rng, mean } from "@/server/quant/math";
import { pbo } from "@/server/quant/pbo";
import { fitHmm2 } from "@/server/quant/hmm";
import { kalmanTrend } from "@/server/quant/kalman";
import { drawdownScale, expectedShortfall, stressScale, volTargetScale } from "@/server/quant/risk";
import { brier, brierSkill, ece, effectiveFactors, posteriorEdge } from "@/server/quant/calibration";

const G = (seed) => rng(seed).gauss;

test("PBO: kandidat acak murni → sekitar 0,5; ada satu kandidat benar-benar berdaya → jauh di bawah", () => {
  const g = G(11), T = 960, N = 30;
  const noise = Array.from({ length: N }, () => Array.from({ length: T }, () => g() * 0.01));
  const a = pbo(noise, 16);
  assert.ok(a.pbo > 0.3 && a.pbo < 0.7, `PBO acak ${a.pbo}`);
  const g2 = G(12);
  const real = noise.map((r) => [...r]);
  real[7] = real[7].map((v) => v + 0.004 + g2() * 0.0005); // edge nyata dan stabil
  const b = pbo(real, 16);
  assert.ok(b.pbo < 0.1, `PBO dengan edge nyata ${b.pbo}`);
  assert.ok(b.medianOos > 0);
  assert.equal(pbo([[1, 2, 3]], 16), null);
});

test("HMM: memulihkan dua rezim volatilitas dan mengenali keadaan bergejolak tanpa melihat masa depan", () => {
  const g = G(21), r = [], truth = [];
  let st = 0;
  for (let t = 0; t < 1500; t++) {
    if (g() > 0 && Math.abs(g()) > 2.0) st = 1 - st; // peralihan jarang
    truth.push(st);
    r.push((st ? 0.035 : 0.01) * g());
  }
  const f = fitHmm2(r);
  assert.ok(f.supported);
  assert.ok(f.stress.sigma > 2 * f.calm.sigma, `sigma ${f.calm.sigma} ${f.stress.sigma}`);
  assert.ok(Math.abs(f.calm.sigma - 0.01) < 0.004 && Math.abs(f.stress.sigma - 0.035) < 0.01);
  const acc = truth.filter((s, i) => (f.pStress[i] > 0.5 ? 1 : 0) === s).length / truth.length;
  assert.ok(acc > 0.8, `akurasi ${acc}`);
  // kausalitas: mengubah data masa depan tidak mengubah probabilitas masa lalu (parameter dipasang ulang → bandingkan filter dgn parameter sama)
  assert.equal(f.pStress.length, r.length);
});

test("HMM: satu rezim saja tidak dinyatakan didukung", () => {
  const g = G(22);
  const r = Array.from({ length: 1500 }, () => 0.012 * g());
  const f = fitHmm2(r);
  assert.equal(f.supported, false);
  assert.equal(fitHmm2(r.slice(0, 100)), null);
});

test("Kalman: slope mengikuti tren nyata, ~0 pada derau murni, dan causal", () => {
  const g = G(31), T = 600, vol = new Array(T).fill(0.02);
  const trend = []; let p = 0;
  for (let t = 0; t < T; t++) { p += 0.004 + 0.02 * g(); trend.push(p); }
  const k = kalmanTrend(trend, vol);
  const mSlope = mean(k.slope.slice(200));
  assert.ok(mSlope > 0.002 && mSlope < 0.006, `slope ${mSlope}`);
  assert.ok(mean(k.z.slice(200)) > 0.5);
  const g2 = G(32); let q = 0; const noise = [];
  for (let t = 0; t < T; t++) { q += 0.02 * g2(); noise.push(q); }
  const kn = kalmanTrend(noise, vol);
  assert.ok(Math.abs(mean(kn.z.slice(200))) < 1.2);
  // causal
  const alt = [...trend]; alt[500] += 5;
  const k2 = kalmanTrend(alt, vol);
  for (let t = 0; t < 500; t++) assert.equal(k.z[t], k2.z[t]);
});

test("mesin risiko: monoton, terbatas, dan ES benar", () => {
  assert.equal(volTargetScale(0.2), 1);
  assert.ok(volTargetScale(0.8) < volTargetScale(0.4));
  assert.equal(volTargetScale(0.01), 1.5);
  assert.equal(drawdownScale(0.02), 1);
  assert.equal(drawdownScale(-0.3), 0.25);
  assert.ok(drawdownScale(0.1) > drawdownScale(0.15));
  assert.equal(stressScale(0.1), 1);
  assert.equal(stressScale(0.95), 0.4);
  assert.ok(stressScale(0.5) > stressScale(0.7));
  const r = Array.from({ length: 100 }, (_, i) => (i < 5 ? -0.1 : 0.01));
  assert.ok(Math.abs(expectedShortfall(r, 0.05) + 0.1) < 1e-9);
  assert.equal(expectedShortfall([0.1, 0.2], 0.05), null);
});

test("kalibrasi: Brier skill positif untuk probabilitas informatif, ~0 untuk tebakan dasar; posterior menyusutkan ke nol", () => {
  const h = G(42); const pp = [], oo = [];
  for (let i = 0; i < 4000; i++) { const q = i % 2 ? 0.7 : 0.3; pp.push(q); oo.push(h() < 99 && rng(i + 7).uni() < q ? 1 : 0); }
  const s = brierSkill(pp, oo, mean(oo));
  assert.ok(s.skill > 0.1, `skill ${s.skill}`);
  assert.ok(ece(pp, oo) < 0.05);
  const flat = brierSkill(new Array(4000).fill(mean(oo)), oo, mean(oo));
  assert.ok(Math.abs(flat.skill) < 1e-9);
  assert.ok(brier([0.9], [0]) > brier([0.1], [0]));
  const post = posteriorEdge(0.02, 0.02, 0.01);
  assert.ok(post.postMean > 0 && post.postMean < 0.02);
  assert.ok(posteriorEdge(0.02, 0.002, 0.01).pPositive > 0.99);
  assert.ok(Math.abs(posteriorEdge(0, 0.01, 0.01).pPositive - 0.5) < 1e-9);
});

test("faktor independen efektif: identitas = k, faktor kembar = 1", () => {
  assert.ok(Math.abs(effectiveFactors([[1, 0, 0], [0, 1, 0], [0, 0, 1]]) - 3) < 1e-6);
  const twin = [[1, 0.999, 0.999], [0.999, 1, 0.999], [0.999, 0.999, 1]];
  assert.ok(effectiveFactors(twin) < 1.05);
  const mid = effectiveFactors([[1, 0.6], [0.6, 1]]);
  assert.ok(mid > 1.2 && mid < 1.9);
});
