import test from "node:test";
import assert from "node:assert/strict";
import { quotaProblem } from "../src/lib/quota.ts";

test("quotaProblem: diam bila belum diatur atau di bawah 80%, bersuara di atasnya", () => {
  assert.equal(quotaProblem(9000, undefined), null);
  assert.equal(quotaProblem(null, "10000"), null);
  assert.equal(quotaProblem(7999, "10000"), null);
  assert.match(quotaProblem(8000, "10000") ?? "", /80%/);
  assert.match(quotaProblem(12000, "10000") ?? "", /120%/);
  assert.equal(quotaProblem(5, "abc"), null);
});
