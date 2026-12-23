import test from "node:test";
import assert from "node:assert/strict";
import { push, summarizeHealth, withRetry } from "@/lib/sourceHealth";

const o = (ok, ms = 100, at = 1) => ({ at, ok, ms, err: ok ? undefined : "x" });
test("ringkasan: sehat, terganggu, mati, kosong", () => {
  assert.equal(summarizeHealth([]).state, "belum ada data");
  assert.equal(summarizeHealth(Array.from({ length: 10 }, () => o(true))).state, "sehat");
  assert.equal(summarizeHealth([...Array.from({ length: 6 }, () => o(true)), o(false), o(false), o(true), o(true)]).state, "terganggu");
  assert.equal(summarizeHealth([o(true), o(true), o(true), o(true), o(false), o(false), o(false)]).state, "mati");
});
test("median latensi hanya dari panggilan berhasil dan ring dibatasi", () => {
  const s = summarizeHealth([o(true, 300), o(true, 100), o(false, 9000), o(true, 200)]);
  assert.equal(s.p50Ms, 200);
  assert.equal(push([o(true), o(true), o(true)], o(true), 3).length, 3);
});
test("ulang untuk 5xx lalu berhasil, tidak mengulang 404", async () => {
  let n = 0;
  const r = await withRetry(async () => new Response("", { status: n++ === 0 ? 503 : 200 }), { delayMs: 1 });
  assert.equal(r.status, 200); assert.equal(n, 2);
  let m = 0;
  const r2 = await withRetry(async () => { m++; return new Response("", { status: 404 }); }, { delayMs: 1 });
  assert.equal(r2.status, 404); assert.equal(m, 1);
});
test("galat jaringan diulang sekali lalu dilempar", async () => {
  let n = 0;
  await assert.rejects(withRetry(async () => { n++; throw new Error("putus"); }, { delayMs: 1 }), /putus/);
  assert.equal(n, 2);
});
