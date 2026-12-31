import test from "node:test";
import assert from "node:assert/strict";
import { CATALOG, CATALOG_TOTAL, TOOLS_TOTAL, FEATURES_TOTAL, scrub } from "../src/lib/loginCatalog.ts";
import { NAV, STOCKS_NAV, links } from "../src/lib/nav.ts";

test("katalog login = semua tautan menu aplikasi (tidak bisa berbeda)", () => {
  const n = (cats) => cats.reduce((m, c) => m + links(c).length, 0);
  assert.equal(CATALOG.find((e) => e.id === "crypto").count, n(NAV));
  assert.equal(CATALOG.find((e) => e.id === "stocks").count, n(STOCKS_NAV));
  assert.equal(CATALOG_TOTAL, n(NAV) + n(STOCKS_NAV));
  assert.ok(CATALOG.every((e) => e.groups.every((g) => g.entries.flatMap((x) => x.items).length === g.count)));
});

test("alat dan fitur dipisah: 65 alat, fitur = isi submenu", () => {
  assert.equal(TOOLS_TOTAL, 65);
  assert.equal(CATALOG.find((e) => e.id === "crypto").tools, 31);
  assert.equal(CATALOG.find((e) => e.id === "stocks").tools, 34);
  assert.equal(TOOLS_TOTAL + FEATURES_TOTAL, CATALOG_TOTAL);
});

test("halaman publik tidak membocorkan nama penyedia data", () => {
  const txt = JSON.stringify(CATALOG.map((e) => e.groups.map((g) => [g.label, g.desc, g.entries.map((x) => [x.parent, x.items.map((i) => [i.label, i.desc])])])));
  assert.doesNotMatch(txt, /Deribit|Hyperliquid|KSEI|RSS|Yahoo|CoinGecko|Binance|TradingView|Stockbit|Etherscan/i);
  assert.equal(scrub("Opsi (Deribit)"), "Opsi");
  assert.equal(scrub("Pemegang ≥1% KSEI: jaringan"), "Pemegang ≥1% data resmi: jaringan");
});

test("Intelijen lintas pasar ada di menu Makro", () => {
  assert.ok(links(NAV.find((c) => c.id === "research")).some((l) => l.href === "/macro?tab=intel"));
});

import { PLAIN_IDS } from "../src/lib/loginCatalog.ts";
test("setiap alat yang punya istilah teknis di menu punya penjelasan awam; tiap id penjelasan benar-benar ada di menu", () => {
  const ids = new Set(CATALOG.flatMap((e) => e.groups.flatMap((g) => g.entries.flatMap((x) => x.items.map((i) => i.id)))));
  for (const id of PLAIN_IDS) assert.ok(ids.has(id), `id tidak ada di menu: ${id}`);
  // semua alat tanpa induk (tampil sebagai baris) harus punya deskripsi
  for (const e of CATALOG) for (const g of e.groups) for (const x of g.entries.filter((y) => !y.parent)) for (const i of x.items) assert.ok(i.desc, `tanpa deskripsi: ${i.id}`);
});

import { readdirSync as _rd, readFileSync as _rfs } from "node:fs";
test("komponen dan halaman login tidak menyebut nama penyedia data", () => {
  const dir = new URL("../src/components/login/", import.meta.url);
  const files = _rd(dir).filter((f) => f.endsWith(".tsx")).map((f) => _rfs(new URL(f, dir), "utf8"));
  files.push(_rfs(new URL("../src/app/login/page.tsx", import.meta.url), "utf8"));
  for (const src of files) assert.doesNotMatch(src.replace(/import .*\n/g, ""), /KSEI|Deribit|Hyperliquid|Yahoo|CoinGecko|Binance|TradingView|Stockbit|Etherscan|DefiLlama|DexScreener|Blockscout|OKX/i);
});

test("halaman publik /tentang dan llms.txt tidak menulis jumlah alat secara manual (harus dari menu)", () => {
  for (const f of ["../src/app/tentang/page.tsx", "../src/app/llms.txt/route.ts"]) {
    const src = _rfs(new URL(f, import.meta.url), "utf8");
    assert.doesNotMatch(src, /\b\d{2,3} (alat|tools)\b/i, `${f}: angka alat tertulis manual`);
    assert.doesNotMatch(src, /\b\d{2} untuk (kripto|saham)/i, `${f}: rincian alat per ruang kerja tertulis manual`);
  }
});
