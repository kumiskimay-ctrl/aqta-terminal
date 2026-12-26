import test from "node:test";
import assert from "node:assert/strict";
import { breakerOpen, tripBreaker, resetBreakers } from "../src/server/breaker.ts";
import { getJson, cached } from "../src/server/cache.ts";

test("pemutus arus: terbuka setelah 429, menutup setelah waktunya", async () => {
  resetBreakers();
  assert.equal(await breakerOpen("a.test", 1000), false);
  tripBreaker("a.test", 60, 1000);
  assert.equal(await breakerOpen("a.test", 2000), true);
  assert.equal(await breakerOpen("a.test", 62_000), false);
  assert.equal(await breakerOpen("b.test", 2000), false);
});

test("getJson: satu 429 menghentikan percobaan dan host berikutnya tidak dipanggil", async () => {
  resetBreakers();
  let calls = 0;
  const orig = globalThis.fetch;
  globalThis.fetch = async () => { calls++; return new Response("x", { status: 429, headers: { "retry-after": "30" } }); };
  try {
    await assert.rejects(getJson("https://limit.test/a"), /429/);
    assert.equal(calls, 1);
    await assert.rejects(getJson("https://limit.test/b"), /429/);
    assert.equal(calls, 1, "tidak ada panggilan lagi saat istirahat");
    globalThis.fetch = async () => { calls++; return Response.json({ ok: 1 }); };
    assert.deepEqual(await getJson("https://other.test/x"), { ok: 1 });
  } finally { globalThis.fetch = orig; }
});

test("cached: saat sumber istirahat, data terakhir yang valid tetap dipakai", async () => {
  const key = `t:${Math.random()}`;
  const a = await cached(key, 1, async () => ({ v: 1 }));
  assert.equal(a.stale, false);
  await new Promise((r) => setTimeout(r, 5));
  const b = await cached(key, 1, async () => { throw new Error("x menjawab 429"); });
  assert.equal(b.stale, true);
  assert.deepEqual(b.value, { v: 1 });
});

import { put, snapshot } from "../src/server/cache.ts";
test("snapshot: memakai salinan penjadwal tanpa memanggil sumber", async () => {
  const key = `snap:${Math.random()}`;
  await put(key, { v: 7 });
  let calls = 0;
  const r = await snapshot(key, 1000, async () => { calls++; return { v: 9 }; });
  assert.deepEqual(r.value, { v: 7 });
  assert.equal(calls, 0);
  const r2 = await snapshot(`snap:kosong:${Math.random()}`, 1000, async () => { calls++; return { v: 9 }; });
  assert.deepEqual(r2.value, { v: 9 });
  assert.equal(calls, 1);
});
