import test from "node:test";
import assert from "node:assert/strict";
import { cached, getJson } from "../src/server/cache.ts";
import { rSetEx } from "../src/server/redis.ts";

test("getJson mencoba ulang saat 429 lalu berhasil", async () => {
  const real = globalThis.fetch; let n = 0;
  globalThis.fetch = async () => (++n < 3 ? new Response("x", { status: 429, headers: { "retry-after": "0" } }) : Response.json({ ok: 1 }));
  try { assert.deepEqual(await getJson("https://api.example.com/a"), { ok: 1 }); assert.equal(n, 3); } finally { globalThis.fetch = real; }
});

test("getJson tidak mengulang galat 404", async () => {
  const real = globalThis.fetch; let n = 0;
  globalThis.fetch = async () => { n++; return new Response("x", { status: 404 }); };
  try { await assert.rejects(getJson("https://api.example.com/b"), /404/); assert.equal(n, 1); } finally { globalThis.fetch = real; }
});

test("sumber gagal dan memori kosong: pakai salinan terakhir yang berhasil dari Redis, bertanda lama", async () => {
  await rSetEx("aqta:lg:v1:uji-kosong", JSON.stringify({ at: 1700000000000, value: [1, 2, 3] }), 60);
  const r = await cached("uji-kosong", 1000, async () => { throw new Error("api.coingecko.com menjawab 429"); });
  assert.deepEqual(r.value, [1, 2, 3]); assert.equal(r.stale, true); assert.equal(r.at, 1700000000000);
});

test("tanpa salinan sama sekali, galat tetap dilempar", async () => {
  await assert.rejects(cached("uji-tidak-ada", 1000, async () => { throw new Error("gagal"); }), /gagal/);
});

import { put, peek } from "../src/server/cache.ts";
test("put menyimpan ke memori dan Redis, peek membacanya kembali", async () => {
  const at = await put("uji-put", { a: 1 });
  const r = await peek("uji-put");
  assert.deepEqual(r.value, { a: 1 }); assert.equal(r.at, at);
});
