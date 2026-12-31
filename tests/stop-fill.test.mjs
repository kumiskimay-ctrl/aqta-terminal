import test from "node:test";
import assert from "node:assert/strict";
import { stopFillPrice } from "@/lib/stopFill";

test("stop long: tanpa gap diisi di stop, gap turun diisi di open", () => {
  assert.equal(stopFillPrice(1, 100, 105), 100);
  assert.equal(stopFillPrice(1, 100, 92), 92);
});
test("stop short: tanpa gap diisi di stop, gap naik diisi di open", () => {
  assert.equal(stopFillPrice(-1, 100, 95), 100);
  assert.equal(stopFillPrice(-1, 100, 108), 108);
});

import { readFileSync } from "node:fs";
test("Paper trading memakai stopFillPrice untuk stop loss (tidak diisi di harga SL bila harga sudah melewatinya)", () => {
  const src = readFileSync(new URL("../src/components/tools/Paper.tsx", import.meta.url), "utf8");
  assert.match(src, /stopFillPrice\(/);
  assert.doesNotMatch(src, /reason = "Stop loss"; exit = p\.sl;/);
});
