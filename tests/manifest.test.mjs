import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import manifest from "../src/app/manifest.ts";

test("manifest memenuhi syarat pemasangan (nama, start_url, ikon 192 dan 512 yang ada di public)", () => {
  const m = manifest();
  assert.equal(m.name, "AQUANT CORE");
  assert.equal(m.display, "standalone");
  assert.equal(m.start_url, "/");
  const sizes = m.icons.map((i) => i.sizes);
  assert.ok(sizes.includes("192x192") && sizes.includes("512x512"));
  assert.ok(m.icons.some((i) => i.purpose === "maskable"));
  for (const i of m.icons) assert.ok(existsSync(`public${i.src}`), i.src);
});
