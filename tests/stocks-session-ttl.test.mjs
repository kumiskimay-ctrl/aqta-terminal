import test from "node:test";
import assert from "node:assert/strict";
import { lastCloseMs, sinceClose } from "@/lib/stocks/sessionTtl";
import { needsAi } from "@/lib/stocks/newsAi";

// Kamis 24 Des 2026
const at = (d, h, m = 0) => Date.UTC(2026, 11, d, h, m);

test("sebelum penutupan, penutupan terakhir adalah hari kerja sebelumnya", () => {
  assert.equal(lastCloseMs(at(24, 3)), at(23, 11, 25));
});
test("sesudah 18.25 WIB penutupan terakhir adalah hari ini", () => {
  assert.equal(lastCloseMs(at(24, 11, 30)), at(24, 11, 25));
});
test("akhir pekan memakai penutupan Jumat", () => {
  assert.equal(lastCloseMs(at(26, 5)), at(25, 11, 25)); // Sabtu
  assert.equal(lastCloseMs(at(28, 2)), at(25, 11, 25)); // Senin dini hari
});
test("data diambil sesudah penutupan tetap segar sepanjang hari berikutnya, data lama tidak", () => {
  const fetched = at(24, 11, 30);
  const now = at(25, 4);
  assert.ok(now - fetched < sinceClose(now), "segar");
  const old = at(24, 8);
  assert.ok(!(at(24, 12) - old < sinceClose(at(24, 12))), "diambil sebelum tutup, harus dimuat ulang");
});
test("hanya berita material yang dikirim ke AI", () => {
  const n = (topics) => ({ title: "t", link: "l", topics });
  assert.equal(needsAi(n(["Dividen"])), true);
  assert.equal(needsAi(n(["Regulasi", "Kepemilikan"])), false);
  assert.equal(needsAi(n(["Pasar"])), false);
});
