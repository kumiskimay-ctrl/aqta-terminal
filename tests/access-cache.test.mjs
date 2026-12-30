import test from "node:test";
import assert from "node:assert/strict";
import { accessFresh, accessState, grantDays, POS_TTL_MS, NEG_TTL_MS } from "../src/server/billing.ts";

test("cache status bayar: aktif lama, belum aktif singkat tapi tidak 5 detik", () => {
  const now = 1_000_000;
  assert.equal(accessFresh(undefined, now), false);
  assert.equal(accessFresh({ until: now + 1e9, at: now - POS_TTL_MS + 1 }, now), true);
  assert.equal(accessFresh({ until: now + 1e9, at: now - POS_TTL_MS - 1 }, now), false);
  assert.equal(accessFresh({ until: 0, at: now - NEG_TTL_MS + 1 }, now), true);
  assert.equal(accessFresh({ until: 0, at: now - NEG_TTL_MS - 1 }, now), false);
  assert.ok(NEG_TTL_MS >= 15_000);
});

test("accessState: pengguna baru = no, setelah grantDays = yes, permintaan bersamaan konsisten", async () => {
  const email = `t${Math.random()}@example.com`;
  const many = await Promise.all(Array.from({ length: 30 }, () => accessState(email)));
  assert.ok(many.every((x) => x === "no"));
  await grantDays(email, 30);
  assert.equal(await accessState(email), "yes");
});
