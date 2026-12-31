import test from "node:test";
import assert from "node:assert/strict";
import { legacyHostRedirect } from "@/lib/legacyHost";

test("alamat vercel.app lama dialihkan ke domain utama, path dan query dibawa", () => {
  assert.equal(legacyHostRedirect("aquant-core.vercel.app", "GET", "/stocks", "?tab=plan"), "https://aquantcore.com/stocks?tab=plan");
  assert.equal(legacyHostRedirect("aquant-labs.vercel.app", "GET", "/", ""), "https://aquantcore.com/");
  assert.equal(legacyHostRedirect("WWW.aquantcore.com", "GET", "/login", ""), "https://aquantcore.com/login");
});

test("domain utama, deployment lain, rute API, dan metode selain GET tidak dialihkan", () => {
  assert.equal(legacyHostRedirect("aquantcore.com", "GET", "/", ""), null);
  assert.equal(legacyHostRedirect("aquant-labs-i2l4a1uc9-aqta1.vercel.app", "GET", "/", ""), null);
  assert.equal(legacyHostRedirect("aquant-core.vercel.app", "GET", "/api/cron/markets", ""), null);
  assert.equal(legacyHostRedirect("aquant-core.vercel.app", "POST", "/stocks", ""), null);
  assert.equal(legacyHostRedirect(null, "GET", "/", ""), null);
});
