import test from "node:test";
import assert from "node:assert/strict";
import { checkUsername, checkPassword, hashPassword, verifyHash, identityOf, isLocalIdentity, registerAccount, verifyAccount, LOCAL_DOMAIN } from "../src/server/localAccounts.ts";

test("ID: aturan format dan nama terlarang", () => {
  assert.deepEqual(checkUsername(" Budi.Trader "), { ok: true, username: "budi.trader" });
  for (const bad of ["abc", "a".repeat(25), "bu di", "budi..x", "budi.", "-budi", "admin", "AquantCore", "budi@gmail.com", "", null, 5]) assert.equal(checkUsername(bad).ok, false, String(bad));
});

test("kata sandi: panjang dan terlalu mudah", () => {
  assert.ok(checkPassword("short", "budi"));
  assert.ok(checkPassword("password1", "budi"));
  assert.ok(checkPassword("budi.trader", "budi.trader"));
  assert.ok(checkPassword("aaaaaaaaaa", "budi"));
  assert.equal(checkPassword("kopi-susu-2026!", "budi"), null);
  assert.ok(checkPassword("x".repeat(101), "budi"));
});

test("hash: acak per pengguna, benar lulus, salah ditolak, tidak menyimpan teks asli", async () => {
  const a = await hashPassword("kopi-susu-2026!");
  const b = await hashPassword("kopi-susu-2026!");
  assert.notEqual(a, b);
  assert.ok(!a.includes("kopi"));
  assert.equal(await verifyHash("kopi-susu-2026!", a), true);
  assert.equal(await verifyHash("kopi-susu-2027!", a), false);
  assert.equal(await verifyHash("x", "rusak"), false);
});

test("identitas akun situs tidak bertabrakan dengan email nyata", () => {
  assert.equal(identityOf("budi"), `budi@${LOCAL_DOMAIN}`);
  assert.equal(isLocalIdentity("budi@akun.aquantcore.com"), true);
  assert.equal(isLocalIdentity("BUDI@AKUN.AQUANTCORE.COM"), true);
  assert.equal(isLocalIdentity("budi@gmail.com"), false);
  assert.equal(isLocalIdentity(undefined), false);
});

test("daftar, masuk, ID kembar ditolak, ID tak dikenal ditolak", async () => {
  const id = `uji${Date.now().toString(36)}`;
  assert.equal(await registerAccount(id, "kopi-susu-2026!"), "ok");
  assert.equal(await registerAccount(id, "lain-lagi-2026!"), "taken");
  assert.equal(await verifyAccount(id, "kopi-susu-2026!"), true);
  assert.equal(await verifyAccount(id, "salah-salah-1"), false);
  assert.equal(await verifyAccount(`${id}zzz`, "kopi-susu-2026!"), false);
});

test("pendaftar bersamaan: hanya satu yang mendapat ID", async () => {
  const id = `race${Date.now().toString(36)}`;
  const r = await Promise.all([1, 2, 3, 4, 5].map((i) => registerAccount(id, `kata-sandi-${i}-aman`)));
  assert.equal(r.filter((x) => x === "ok").length, 1);
});
