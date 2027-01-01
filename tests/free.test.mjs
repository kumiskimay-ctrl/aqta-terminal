import test from "node:test"; import assert from "node:assert/strict";
const { isFree } = await import("../src/server/billing.ts");
test("isFree", () => {
  process.env.FREE_EMAILS = " A@x.com,b@y.com ";
  assert.equal(isFree("a@x.com"), true); assert.equal(isFree("B@Y.com"), true);
  assert.equal(isFree("c@x.com"), false); assert.equal(isFree(null), false);
  process.env.FREE_EMAILS = ""; assert.equal(isFree("a@x.com"), false);
});
