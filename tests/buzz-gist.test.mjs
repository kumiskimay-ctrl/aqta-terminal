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

import { cleanSnippet, topicLabel } from "../src/lib/buzzGist.ts";

test("cleanSnippet membersihkan HTML ter-escape dan membuang boilerplate", () => {
  const raw = '&lt;p&gt;Bitcoin fell 3% on Tuesday as traders weighed new tariff threats. Analysts expect volatility to persist this week.&lt;/p&gt;&lt;p&gt;The post BTC drops appeared first on Example News.&lt;/p&gt;';
  const s = cleanSnippet(raw, "BTC drops");
  assert.ok(s.startsWith("Bitcoin fell 3% on Tuesday"));
  assert.ok(!/appeared first|<|&lt;/.test(s));
  assert.ok(s.length <= 152);
});
test("cleanSnippet menolak deskripsi yang hanya mengulang judul (gaya Google News)", () => {
  const title = "Oil prices fall as Trump signals no immediate strikes on Iran";
  assert.equal(cleanSnippet(`<a href="x">${title}</a>&nbsp;&nbsp;<font>Crypto Briefing</font>`, title), null);
  assert.equal(cleanSnippet("terlalu pendek", title), null);
});
test("topicLabel hanya menyebut topik yang ada di judul", () => {
  assert.equal(topicLabel("Oil prices fall as Trump signals no immediate strikes on Iran"), "Seputar: minyak, Iran, konflik");
  assert.equal(topicLabel("Halo dunia"), null);
});
