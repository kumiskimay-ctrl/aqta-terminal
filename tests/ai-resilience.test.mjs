import test from "node:test";
import assert from "node:assert/strict";

process.env.AI_PROVIDER = "openai"; process.env.AI_API_KEY = "k"; process.env.AI_BASE_URL = "https://llm.example.com/v1"; process.env.AI_MODEL = "m";
process.env.AI_DAILY_CALL_LIMIT = "1"; process.env.AI_USER_DAILY_LIMIT = "5";
const { runAnalysis } = await import("../src/server/ai/engine.ts");

const reply = { judul: "J", ringkasan: "R", fakta: [], interpretasi: [], prediksi: [], risiko: [], celah_data: [] };
let calls = 0;
const real = globalThis.fetch;
globalThis.fetch = async () => { calls++; return Response.json({ choices: [{ message: { content: JSON.stringify(reply) } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }); };
const pk = (price) => ({ feature: "stock", version: "v-hari-ini", asOf: null, sources: [{ id: "idx", label: "x" }], facts: { harga: price }, gaps: [] });
const opt = (price, user = "a@a.com") => ({ feature: "stock", user, packet: pk(price), task: "t", ttlSec: 3600 });

test("permintaan sama berbagi satu panggilan AI", async () => {
  const rs = await Promise.all([runAnalysis(opt(100)), runAnalysis(opt(100)), runAnalysis(opt(100))]);
  assert.ok(rs.every((r) => r.ok)); assert.equal(calls, 1);
});

test("jatah habis dan harga berubah: pakai hasil terakhir, bukan galat", async () => {
  const r = await runAnalysis(opt(101, "b@b.com"));
  assert.equal(r.ok, true); assert.equal(r.meta.cached, true); assert.equal(calls, 1);
});

test("tanpa hasil terakhir untuk pertanyaan lain, galat kuota tetap jelas", async () => {
  const r = await runAnalysis({ ...opt(5), packet: { ...pk(5), version: "v-lain" } });
  assert.equal(r.ok, false); assert.equal(r.code, "budget");
});
