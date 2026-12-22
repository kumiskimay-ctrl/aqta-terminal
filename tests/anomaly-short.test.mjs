import test from "node:test";
import assert from "node:assert/strict";
import { detectAnomalies } from "../src/lib/stocks/anomaly.ts";

const rows = (n, f) => Array.from({ length: n }, (_, i) => ({ date: `${2025 + Math.floor((8 + i) / 4)}-${String(((8 + i) % 4) * 3 + 3).padStart(2, "0")}-30`, v: f(i) }));
const base = { gp: 400, op: 200, cfo: 90, fcf: 50, assets: 5000, liab: 2000, equity: 3000, cash: 500, debt: 800 };

test("riwayat pendek (5 kuartal) tetap menghasilkan pemeriksaan yang cukup", () => {
  const r = detectAnomalies(rows(5, (i) => ({ ...base, rev: 1000 + i * 50, ni: 100 + i * 10 })));
  assert.ok(r.checked >= 6);
  assert.equal(r.limited, true);
  assert.notEqual(r.verdict, "Data kurang");
});

test("riwayat pendek: lonjakan pendapatan ekstrem ditandai dengan batas tetap", () => {
  const r = detectAnomalies(rows(5, (i) => ({ ...base, rev: i === 4 ? 5000 : 1000, ni: 100 })));
  assert.ok(r.items.some((a) => a.id === "jump-rev"));
});

test("data terlalu sedikit (2 kuartal) tetap Data kurang", () => {
  assert.equal(detectAnomalies(rows(2, () => ({ ...base, rev: 1000, ni: 100 }))).verdict, "Data kurang");
});

import { mergeQuarters } from "../src/server/quarterly.ts";
test("mergeQuarters: angka resmi menang, kekurangan diisi sumber kedua, urut terbaru dulu", () => {
  const m = mergeQuarters([{ date: "2026-03-31", v: { rev: 10 } }], [{ date: "2026-03-31", v: { rev: 99, ni: 5 } }, { date: "2025-12-31", v: { rev: 7 } }]);
  assert.deepEqual(m.map((r) => r.date), ["2026-03-31", "2025-12-31"]);
  assert.deepEqual(m[0].v, { rev: 10, ni: 5 });
});
