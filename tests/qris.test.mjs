import test from "node:test";
import assert from "node:assert/strict";

process.env.QRIS = "1";
process.env.QRIS_NOTIFY_SECRET = "x".repeat(32);
const { parseIncomingAmount } = await import("../src/lib/qrisParse.ts");
const q = await import("../src/server/qris.ts");
const { PLANS, paidUntil } = await import("../src/server/billing.ts");

test("baca nominal hanya dari notifikasi uang masuk yang jelas", () => {
  assert.equal(parseIncomingAmount("Kamu menerima pembayaran Rp50.123 dari BUDI"), 50123);
  assert.equal(parseIncomingAmount("Pembayaran diterima sebesar Rp 130.007,00"), 130007);
  assert.equal(parseIncomingAmount("Kamu membayar Rp50.123 ke TOKO"), null);
  assert.equal(parseIncomingAmount("Promo cashback Rp10.000 untukmu"), null);
  assert.equal(parseIncomingAmount("Kamu menerima Rp50.123. Saldo Rp900.000"), 50123);
  assert.equal(parseIncomingAmount("Yeay! Rp50.123 sudah masuk ke saldo bisnismu"), 50123);
  assert.equal(parseIncomingAmount("Saldo DANA bertambah Rp50.123"), 50123);
  assert.equal(parseIncomingAmount("Budi meminta uang Rp50.123, dana masuk setelah kamu setuju"), null);
  assert.equal(parseIncomingAmount("Kamu menerima Rp50.123 dan Rp10.000"), null);
});

test("nominal unik, aktif sekali saja", async () => {
  const a = await q.createInvoice("a@uji.test", PLANS[0]);
  const b = await q.createInvoice("b@uji.test", PLANS[0]);
  assert.notEqual(a.amount, b.amount);
  assert.equal((await q.createInvoice("a@uji.test", PLANS[0])).id, a.id);
  const text = `Kamu menerima Rp${a.amount.toLocaleString("id-ID")}`;
  assert.equal(await q.handleQrisText(text), "aktif");
  const until = await paidUntil("a@uji.test");
  assert.ok(until > Date.now() + 29 * 86_400_000);
  assert.equal(await q.handleQrisText(text), "tidak cocok");
  assert.equal(await paidUntil("a@uji.test"), until);
  assert.equal(await paidUntil("b@uji.test"), 0);
  assert.equal(await q.settle(b.id, "rejected"), true);
  assert.equal(await q.settle(b.id, "paid"), false);
});

test("kunci notifikasi wajib cocok", () => {
  assert.equal(q.secretOk("x".repeat(32)), true);
  assert.equal(q.secretOk("y".repeat(32)), false);
  assert.equal(q.secretOk(null), false);
});
