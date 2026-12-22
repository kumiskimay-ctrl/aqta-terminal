import assert from "node:assert/strict";
import test from "node:test";
import { kindFromTag, tronInternal, tronToBase58, tronToHex } from "../src/server/tronFlow.ts";

test("alamat USDT Tron bolak-balik base58 <-> heksa", () => {
  const hex = tronToHex("TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t");
  assert.equal(hex, "0xa614f803b6fd780986a42c78ec9c7f77e6ded13c");
  assert.equal(tronToBase58(hex), "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t");
  assert.equal(tronInternal("41a614f803b6fd780986a42c78ec9c7f77e6ded13c"), hex);
});
test("alamat rusak ditolak", () => {
  assert.equal(tronToHex("TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6u"), null);
  assert.equal(tronToHex("0xabc"), null);
});
test("tag Tronscan menjadi jenis entitas", () => {
  assert.equal(kindFromTag("Binance-Hot 2"), "cex");
  assert.equal(kindFromTag("SunSwap V2 Router"), "dex");
  assert.equal(kindFromTag("Random user"), null);
});
