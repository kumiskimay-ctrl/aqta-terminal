import test from "node:test";
import assert from "node:assert/strict";
import { aiConfig, aiEnabled, aiFallback } from "@/server/ai/config";

const keep = { ...process.env };
const reset = () => { for (const k of Object.keys(process.env)) if (/^(AI_|ANTHROPIC_|VERCEL$)/.test(k)) delete process.env[k]; };
test.afterEach(() => { reset(); Object.assign(process.env, keep); });

test("di Vercel tanpa kunci AI, AI mati (tidak jatuh ke gateway berbayar)", () => {
  reset(); process.env.VERCEL = "1";
  assert.equal(aiEnabled(), false);
  assert.notEqual(aiConfig().provider, "gateway");
});

test("gateway hanya aktif bila diminta eksplisit", () => {
  reset(); process.env.VERCEL = "1"; process.env.AI_PROVIDER = "gateway";
  assert.equal(aiConfig().provider, "gateway");
});

test("penyedia gratis (openai-compatible) berbiaya nol dan penyedia cadangan hanya aktif bila lengkap", () => {
  reset(); process.env.AI_PROVIDER = "openai"; process.env.AI_API_KEY = "k"; process.env.AI_BASE_URL = "https://x/v1"; process.env.AI_MODEL = "m";
  assert.equal(aiEnabled(), true);
  assert.equal(aiConfig().priceInPerMTok, 0);
  assert.equal(aiFallback(), null);
  process.env.AI_FALLBACK_API_KEY = "k2"; process.env.AI_FALLBACK_BASE_URL = "https://y/v1/"; process.env.AI_FALLBACK_MODEL = "m2";
  assert.deepEqual(aiFallback(), { key: "k2", base: "https://y/v1", model: "m2" });
});
