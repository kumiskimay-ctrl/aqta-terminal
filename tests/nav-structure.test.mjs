import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NAV, STOCKS_NAV, links, stocksTabs, stocksGroupOf, hrefParts, isLinkActive } from "@/lib/nav";
import { GOALS, featureGroups, countFeatures, matches } from "@/lib/featureMap";

const all = [...NAV, ...STOCKS_NAV].flatMap(links);

test("id menu unik di seluruh navigasi", () => {
  const ids = all.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("tiap tab Stocks muncul tepat sekali", () => {
  const tabs = stocksTabs().map(([id]) => id);
  assert.equal(new Set(tabs).size, tabs.length);
  assert.ok(tabs.length >= 37);
});

test("semua tab yang dirender halaman /stocks terjangkau dari menu", () => {
  const src = readFileSync("src/app/(terminal)/stocks/page.tsx", "utf8");
  const rendered = [...src.matchAll(/\{tab === "([a-z]+)"/g)].map((m) => m[1]);
  const inMenu = new Set(stocksTabs().map(([id]) => id));
  const missing = rendered.filter((t) => !inMenu.has(t));
  assert.deepEqual(missing, [], `tab tanpa tautan menu: ${missing.join(", ")}`);
  const unrendered = [...inMenu].filter((t) => !rendered.includes(t));
  assert.deepEqual(unrendered, [], `tautan menu tanpa tampilan: ${unrendered.join(", ")}`);
});

test("stocksGroupOf menemukan kelompok tiap tab dan tiap kelompok punya deskripsi", () => {
  for (const [id] of stocksTabs()) assert.ok(stocksGroupOf(id), id);
  for (const c of [...NAV, ...STOCKS_NAV]) assert.ok(c.desc && c.desc.length > 10, `kelompok ${c.id} tanpa deskripsi`);
});

test("setiap pintasan 'Saya ingin' menuju tautan yang ada di menu", () => {
  const hrefs = new Set(all.map((l) => l.href));
  for (const g of GOALS) assert.ok(hrefs.has(g.href), g.href);
});

test("peta fitur sama dengan menu dan pencarian bekerja", () => {
  assert.equal(featureGroups("stocks").flatMap((g) => g.items).length, countFeatures("stocks"));
  const broker = featureGroups("stocks").flatMap((g) => g.items).filter((l) => matches(l, "EAGLE"));
  assert.ok(broker.length >= 1);
  assert.ok(matches({ id: "x", label: "A", href: "/" }, "  "));
});

test("tab bawaan tiap halaman tetap dikenali dan aktif", () => {
  const home = all.find((l) => l.id === "s-home");
  assert.equal(isLinkActive(home, "/stocks", null), true);
  assert.equal(hrefParts("/stocks?tab=aliran").tab, "aliran");
});

test("pintasan bar bawah HP memakai kelompok dan tautan yang ada", () => {
  const src = readFileSync("src/components/nav/MobileNav.tsx", "utf8");
  const cats = new Set([...NAV, ...STOCKS_NAV].map((c) => c.id));
  const hrefs = new Set(all.map((l) => l.href));
  const rows = [...src.matchAll(/\{ cat: "([^"]+)", href: "([^"]+)"/g)];
  assert.ok(rows.length >= 8);
  for (const [, cat, href] of rows) {
    assert.ok(cats.has(cat), `kelompok ${cat} tidak ada`);
    assert.ok(hrefs.has(href), `tautan ${href} tidak ada di menu`);
  }
});

import { readFileSync as _rf } from "node:fs";
test("IntelView: tab Lintas emiten tanpa input hubungan manual", () => {
  const src = _rf(new URL("../src/components/stocks/IntelView.tsx", import.meta.url), "utf8");
  const a = src.indexOf("function Linkage(");
  const b = src.indexOf("function Anomaly(");
  const seg = src.slice(a, b);
  assert.ok(!/<input|<select|aqta\.intel\.rels|propagate\(/.test(seg), "Lintas emiten tidak boleh meminta pelanggan mengetik hubungan");
});

test("setiap tab Saham punya panduan baca di HowTo, dan HowTo tidak memuat tab yang sudah tidak ada", () => {
  const src = readFileSync(new URL("../src/components/stocks/HowTo.tsx", import.meta.url), "utf8");
  const keys = new Set([...src.matchAll(/^  ([a-z0-9]+): \{ what:/gm)].map((m) => m[1]));
  const tabs = new Set(stocksTabs().map(([id]) => id));
  for (const t of tabs) assert.ok(keys.has(t), `tab tanpa panduan: ${t}`);
  for (const k of keys) assert.ok(tabs.has(k), `panduan untuk tab yang tidak ada di menu: ${k}`);
});
