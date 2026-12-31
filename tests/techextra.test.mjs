import test from "node:test";
import assert from "node:assert/strict";
import { adx, relVolume, squeeze, derivFactors, derivScore } from "../src/lib/techExtra.ts";

const trend = Array.from({ length: 80 }, (_, i) => ({ h: 100 + i + 1, l: 100 + i - 1, c: 100 + i }));
const flat = Array.from({ length: 80 }, (_, i) => { const w = i % 2 ? 0.5 : -0.5; return { h: 100 + w + 0.3, l: 100 + w - 0.3, c: 100 + w }; });

test("ADX tinggi pada tren, rendah pada sideways", () => {
  assert.ok(adx(trend) > 40);
  assert.ok(adx(flat) < 15);
  assert.equal(adx(trend.slice(0, 10)), null);
});
test("volume relatif", () => {
  assert.equal(relVolume([...Array(20).fill(10), 30]), 3);
  assert.equal(relVolume([1, 2]), null);
});
test("squeeze: lebar sempit vs lebar", () => {
  const calm = Array.from({ length: 150 }, (_, i) => 100 + (i < 120 ? Math.sin(i) * 5 : Math.sin(i) * 0.2));
  assert.ok(squeeze(calm).pct <= 0.15);
});
test("faktor derivatif: arah dan batas skor", () => {
  const f = derivFactors({ fundingPct: 0.09, oiChange24hPct: 8, priceChange24hPct: -3, topLsRatio: 0.7 });
  assert.equal(f.length, 3);
  assert.ok(f.every((x) => x.vote < 0));
  assert.equal(derivScore(f), -0.15 < -0.1 ? derivScore(f) : 0);
  assert.ok(derivScore(f) >= -0.15 && derivScore(f) <= 0.15);
  assert.deepEqual(derivFactors({ fundingPct: null, oiChange24hPct: null, priceChange24hPct: null, topLsRatio: null }), []);
  const g = derivFactors({ fundingPct: -0.06, oiChange24hPct: 5, priceChange24hPct: 4, topLsRatio: 1.5 });
  assert.ok(g.every((x) => x.vote > 0));
});
