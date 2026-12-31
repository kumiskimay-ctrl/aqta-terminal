import test from "node:test";
import assert from "node:assert/strict";
import { ARTICLES } from "../src/lib/articles.ts";
import { isPublic } from "../src/lib/publicPaths.ts";

test("slug artikel unik, aman untuk URL, dan semua halaman artikel publik", () => {
  const slugs = ARTICLES.map((a) => a.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const a of ARTICLES) {
    assert.match(a.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(isPublic(`/artikel/${a.slug}`));
  }
  assert.ok(isPublic("/artikel"));
  assert.ok(isPublic("/llms.txt"));
});

test("setiap artikel lengkap: ringkasan, isi, FAQ, tanggal, dan tautan terkait valid", () => {
  const slugs = new Set(ARTICLES.map((a) => a.slug));
  for (const a of ARTICLES) {
    assert.ok(a.title.length > 10 && a.title.length <= 100, a.slug);
    assert.ok(a.description.length >= 60 && a.description.length <= 200, `${a.slug}: description ${a.description.length}`);
    assert.ok(a.answer.length >= 80, a.slug);
    assert.ok(a.blocks.length >= 3, a.slug);
    assert.ok(a.faq.length >= 2, a.slug);
    assert.match(a.published, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(a.updated >= a.published, a.slug);
    for (const r of a.related) assert.ok(slugs.has(r) && r !== a.slug, `${a.slug} -> ${r}`);
  }
});

test("artikel tidak menyebut penyedia data atau menjanjikan untung", () => {
  const text = JSON.stringify(ARTICLES).toLowerCase();
  for (const bad of ["binance", "okx", "coingecko", "geckoterminal", "dexscreener", "yahoo", "stockbit", "coinglass", "pasti untung", "dijamin untung", "profit konsisten"]) assert.ok(!text.includes(bad), bad);
});
