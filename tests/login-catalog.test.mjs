import test from "node:test";
import assert from "node:assert/strict";
import { CATALOG, CATALOG_TOTAL, scrub } from "../src/lib/loginCatalog.ts";
import { NAV, STOCKS_NAV, links } from "../src/lib/nav.ts";

test("katalog login = semua tautan menu aplikasi (tidak bisa berbeda)", () => {
  const n = (cats) => cats.reduce((m, c) => m + links(c).length, 0);
  assert.equal(CATALOG.find((e) => e.id === "crypto").count, n(NAV));
  assert.equal(CATALOG.find((e) => e.id === "stocks").count, n(STOCKS_NAV));
  assert.equal(CATALOG_TOTAL, n(NAV) + n(STOCKS_NAV));
  assert.ok(CATALOG.every((e) => e.groups.every((g) => g.entries.flatMap((x) => x.items).length === g.count)));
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
