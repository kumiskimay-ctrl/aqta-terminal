import test from "node:test";
import assert from "node:assert/strict";
import { foreignFeed } from "@/lib/stocks/foreignFeed";

const day = (date, rows) => ({ date, rows });
const row = (code, o) => ({ code, prev: 100, close: 100, volume: 1000, value: 100000, freq: 10, fBuy: 0, fSell: 0, nrVolume: 0, nrValue: 0, tradable: 0, ...o });

test("asing dan domestik saling berlawanan dan nilai memakai harga rata-rata", () => {
  const r = foreignFeed([day("2026-12-18", [row("AAAA", { fBuy: 300, fSell: 100 })])]);
  const a = r.find((x) => x.b === "ASING"), d = r.find((x) => x.b === "DOMESTIK");
  assert.equal(a.bl - a.sl, 2); // (300-100)/100 lot
  assert.equal(d.bl - d.sl, -2);
  assert.equal(a.bv, 300 * 100);
  assert.equal(a.t, "F"); assert.equal(d.t, "D");
});
test("baris tanpa volume atau nilai dilewati dan lembar asing tidak melebihi volume", () => {
  const r = foreignFeed([day("2026-12-18", [row("BBBB", { volume: 0 }), row("CCCC", { fBuy: 5000, fSell: 0 })])]);
  assert.equal(r.filter((x) => x.s === "BBBB").length, 0);
  const a = r.find((x) => x.s === "CCCC" && x.b === "ASING");
  assert.equal(a.bl, 10); // dipotong ke volume 1000 lembar
});
