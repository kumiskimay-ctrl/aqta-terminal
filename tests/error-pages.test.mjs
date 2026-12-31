import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("halaman 404 dan error akar ada, berbahasa Indonesia, tanpa e.message mentah", () => {
  const nf = readFileSync("src/app/not-found.tsx", "utf8");
  const ge = readFileSync("src/app/global-error.tsx", "utf8");
  assert.match(nf, /Halaman tidak ditemukan/);
  assert.match(ge, /"use client"/);
  assert.match(ge, /<html lang="id">/);
  assert.doesNotMatch(ge, /error\.message|\{error\}/);
});
