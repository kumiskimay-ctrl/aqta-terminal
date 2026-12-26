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
