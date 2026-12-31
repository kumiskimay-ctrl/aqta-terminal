import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { logAndSanitize } from "../src/lib/apiError.ts";

test("logAndSanitize mengembalikan pesan umum, bukan galat teknis", () => {
  const orig = console.error; let logged = "";
  console.error = (...a) => { logged = a.join(" "); };
  const out = logAndSanitize("t", new Error("ECONNRESET api.coingecko.com 429"), "Belum bisa dimuat.");
  console.error = orig;
  assert.equal(out, "Belum bisa dimuat.");
  assert.match(logged, /ECONNRESET/);
});

function walk(d) { return readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; }); }

test("rute API pelanggan tidak mengirim e.message ke respons JSON", () => {
  const bad = [];
  for (const f of walk("src/app/api")) {
    if (!f.endsWith("route.ts") || f.includes("/cron/") || f.includes("/admin/")) continue;
    const src = readFileSync(f, "utf8");
    if (/(?:NextResponse|Response)\.json\([^)]*(?:e|err|error)\s+instanceof\s+Error\s*\?\s*(?:e|err|error)\.message/.test(src)) bad.push(f);
  }
  assert.deepEqual(bad, []);
});

import { friendlyError } from "../src/lib/clientError.ts";

test("friendlyError menyembunyikan galat browser/HTTP, meneruskan kalimat server", () => {
  const fb = "Belum bisa dimuat.";
  assert.equal(friendlyError(new TypeError("Failed to fetch"), fb), fb);
  assert.equal(friendlyError(new SyntaxError("Unexpected token < in JSON"), fb), fb);
  assert.equal(friendlyError(new Error("Gagal (502)"), fb), fb);
  assert.equal(friendlyError(new Error("Permintaan gagal (500)"), fb), fb);
  assert.equal(friendlyError("x", fb), fb);
  assert.equal(friendlyError(new Error("Kode saham tidak dikenali."), fb), "Kode saham tidak dikenali.");
});

test("komponen klien tidak menampilkan e.message mentah dari fetch", () => {
  const files = ["wallet/OnChainFlow", "tools/Backtest", "quant/LabTab", "quant/DecisionTab", "quant/MarketTabs", "stocks/FlowView"];
  const bad = files.map((n) => `src/components/${n}.tsx`).filter((f) => /instanceof Error \? e\.message/.test(readFileSync(f, "utf8")));
  assert.deepEqual(bad, []);
});

test("Forensik pelanggan tidak punya input manual", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync("src/components/stocks/ForensicsView.tsx", "utf8");
  assert.ok(!/<input\b/.test(src), "ForensicsView tidak boleh berisi input manual");
  assert.ok(!/SAMPLE|angka fiktif/.test(src), "tidak boleh ada data contoh fiktif");
});

test("pesan yang sampai ke pelanggan dari AI dan Flow Radar tidak memuat galat mentah atau nama penyedia", () => {
  const eng = readFileSync(new URL("../src/server/ai/engine.ts", import.meta.url), "utf8") + readFileSync(new URL("../src/server/ai/extract.ts", import.meta.url), "utf8");
  assert.doesNotMatch(eng, /Layanan AI gagal: \$\{/, "pesan galat LLM mentah tidak boleh dikirim ke pelanggan");
  const fr = readFileSync(new URL("../src/server/flowRadar.ts", import.meta.url), "utf8");
  const notes = [...fr.matchAll(/notes\.push\(([^;]*)\);/g)].map((m) => m[1]).join("\n");
  assert.doesNotMatch(notes, /Etherscan|Ethplorer|Tronscan|TronGrid|e\.message|watcher/i);
});
