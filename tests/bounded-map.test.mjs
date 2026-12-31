import test from "node:test";
import assert from "node:assert/strict";
import { BoundedMap } from "../src/server/cache.ts";

test("BoundedMap membuang yang paling lama ditulis dan tidak melewati batas", () => {
  const m = new BoundedMap(3);
  for (const k of ["a", "b", "c"]) m.set(k, 1);
  m.set("a", 2); // a jadi yang terbaru
  m.set("d", 1);
  assert.deepEqual([...m.keys()], ["c", "a", "d"]);
  for (let i = 0; i < 1000; i++) m.set(`k${i}`, i);
  assert.equal(m.size, 3);
});
