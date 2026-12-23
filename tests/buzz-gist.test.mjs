import test from "node:test";
import assert from "node:assert/strict";
import { parseGists } from "../src/lib/buzzGist.ts";

test("parseGists mengambil inti sesuai id dan membuang yang tidak valid", () => {
  const text = 'Ini hasilnya:\n[{"id":"g1","inti":"Harga minyak turun karena AS belum akan menyerang Iran."},{"id":"g9","inti":"id tidak dikenal, harus dibuang"},{"id":"g2","inti":"x"},{"id":"g3","inti":"  Whale   PEPE menarik dana besar dari Binance.  "}]';
  const m = parseGists(text, ["g1", "g2", "g3"]);
  assert.equal(m.get("g1"), "Harga minyak turun karena AS belum akan menyerang Iran.");
  assert.equal(m.has("g2"), false);
  assert.equal(m.has("g9"), false);
  assert.equal(m.get("g3"), "Whale PEPE menarik dana besar dari Binance.");
});
test("parseGists aman untuk teks rusak", () => {
  assert.equal(parseGists("bukan json", ["g1"]).size, 0);
  assert.equal(parseGists("[{rusak", ["g1"]).size, 0);
});
