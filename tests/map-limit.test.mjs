import test from "node:test";
import assert from "node:assert/strict";
import { mapLimit } from "../src/lib/mapLimit.ts";

test("mapLimit: urutan terjaga dan konkurensi tidak melewati batas", async () => {
  let run = 0, peak = 0;
  const out = await mapLimit(Array.from({ length: 50 }, (_, i) => i), 5, async (x) => {
    run++; peak = Math.max(peak, run);
    await new Promise((r) => setTimeout(r, 2));
    run--; return x * 2;
  });
  assert.deepEqual(out, Array.from({ length: 50 }, (_, i) => i * 2));
  assert.ok(peak <= 5, `puncak ${peak}`);
  assert.deepEqual(await mapLimit([], 5, async (x) => x), []);
});
