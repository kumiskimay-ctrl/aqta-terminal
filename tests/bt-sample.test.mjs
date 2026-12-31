import test from "node:test";
import assert from "node:assert/strict";
import { wilson95, smallSample, MIN_TRADES } from "@/lib/btSample";

test("wilson95: tanpa trade null, 3 dari 3 tetap rentang lebar", () => {
  assert.equal(wilson95(0, 0), null);
  const [lo, hi] = wilson95(3, 3);
  assert.ok(lo > 0.4 && lo < 0.5, `lo=${lo}`);
  assert.equal(hi, 1);
});
test("wilson95: 50 dari 100 simetris sekitar 0,4–0,6", () => {
  const [lo, hi] = wilson95(50, 100);
  assert.ok(Math.abs(lo - 0.404) < 0.01 && Math.abs(hi - 0.596) < 0.01);
});
test("smallSample: batas 30 trade", () => {
  assert.equal(smallSample(MIN_TRADES - 1), true);
  assert.equal(smallSample(MIN_TRADES), false);
});

import { sampleSub } from "@/lib/btSample";
test("sampleSub: kosong, kecil, cukup", () => {
  assert.equal(sampleSub(0), "belum ada trade");
  assert.match(sampleSub(5), /sampel kecil/);
  assert.equal(sampleSub(30), "30 trade");
});
