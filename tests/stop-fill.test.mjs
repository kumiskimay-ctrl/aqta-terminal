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
