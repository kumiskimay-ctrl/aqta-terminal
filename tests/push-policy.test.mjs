import test from "node:test";
import assert from "node:assert/strict";
import { dayKey, todayCount, whaleThreshold, buzzImportant, quantile, BIG_FLOOR_USD } from "../src/server/pushPolicy.ts";

test("hari menurut WIB", () => {
  assert.equal(dayKey(Date.UTC(2026, 11, 23, 16, 59)), "2026-12-23");
  assert.equal(dayKey(Date.UTC(2026, 11, 23, 17, 0)), "2026-12-24");
});
test("kuota reset saat ganti hari", () => {
  const t = Date.UTC(2026, 11, 23, 5);
  assert.deepEqual(todayCount({ d: "2026-12-23", whale: 4, buzz: 1 }, t), { d: "2026-12-23", whale: 4, buzz: 1 });
  assert.deepEqual(todayCount({ d: "2026-12-22", whale: 5, buzz: 5 }, t), { d: "2026-12-23", whale: 0, buzz: 0 });
});
test("ambang: lantai nominal dan persentil 95", () => {
  assert.equal(whaleThreshold([], 1_000_000), BIG_FLOOR_USD);
  assert.equal(whaleThreshold([], 50_000_000), 50_000_000);
  const xs = Array.from({ length: 100 }, (_, i) => (i + 1) * 1_000_000);
  assert.equal(quantile(xs, 0.95), 96_000_000);
  assert.equal(whaleThreshold(xs, 5_000_000), 96_000_000);
  assert.equal(whaleThreshold(xs.slice(0, 10), 5_000_000), BIG_FLOOR_USD);
});
test("berita penting", () => {
  assert.equal(buzzImportant({ people: [1], tags: [] }), false);
  assert.equal(buzzImportant({ people: [1, 2], tags: [] }), true);
  assert.equal(buzzImportant({ people: [], tags: ["Hack"] }), true);
  assert.equal(buzzImportant({ people: [], tags: ["Memecoin"] }), false);
});
