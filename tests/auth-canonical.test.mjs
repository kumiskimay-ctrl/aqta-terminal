import test from "node:test";
import assert from "node:assert/strict";
import { canonicalLoginUrl } from "../src/server/auth.ts";

test("login dari domain tambahan dialihkan ke domain utama", () => {
  assert.equal(canonicalLoginUrl("https://aquant-core.vercel.app/api/auth/login", "https://aquant-labs.vercel.app/"), "https://aquant-labs.vercel.app/api/auth/login");
});
test("domain utama tidak dialihkan lagi, dan tanpa APP_URL tidak ada pengalihan", () => {
  assert.equal(canonicalLoginUrl("https://aquant-labs.vercel.app/api/auth/login", "https://aquant-labs.vercel.app"), null);
  assert.equal(canonicalLoginUrl("https://x.vercel.app/api/auth/login", undefined), null);
  assert.equal(canonicalLoginUrl("https://x.vercel.app/api/auth/login", "bukan url"), null);
});
