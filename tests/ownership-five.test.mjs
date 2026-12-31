import test from "node:test";
import assert from "node:assert/strict";

import { looksLikeFivePercent } from "../src/lib/stocks/ownership.ts";
test("deteksi berkas ≥5% yang tertukar dengan ≥1%", () => {
  const mk = (min, n = 60) => ({ rows: Array.from({ length: n }, (_, i) => ({ pct: min + i * 0.3 })) });
  assert.equal(looksLikeFivePercent(mk(5.02)).yes, true);
  assert.equal(looksLikeFivePercent(mk(1.01)).yes, false);
  assert.equal(looksLikeFivePercent(mk(1.01), "Pemegang Saham di atas 1% (KSEI).pdf").yes, false);
  assert.equal(looksLikeFivePercent(mk(5.1, 5)).yes, false);
});
