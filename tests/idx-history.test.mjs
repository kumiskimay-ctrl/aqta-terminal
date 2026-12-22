import test from "node:test";
import assert from "node:assert/strict";
import { fingerprint, fingerprintV1 } from "../src/server/idxHistory.ts";

const mk = (n, bump = 0) => Array.from({ length: n }, (_, i) => ({ code: "A" + String(i).padStart(3, "0"), price: 1000 + i + (i === n - 1 ? bump : 0), ch: 0 }));

test("sidik jari mencakup seluruh universe, bukan 60 saham pertama", () => {
  assert.equal(fingerprint(mk(900)), fingerprint(mk(900)));
  assert.notEqual(fingerprint(mk(900)), fingerprint(mk(900, 1)));
  assert.equal(fingerprintV1(mk(900)), fingerprintV1(mk(900, 1))); // format lama buta terhadap emiten ke-900
});
test("sidik jari tidak bergantung pada urutan baris", () => {
  assert.equal(fingerprint(mk(300)), fingerprint(mk(300).reverse()));
});
