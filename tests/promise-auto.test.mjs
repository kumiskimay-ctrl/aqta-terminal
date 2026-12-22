import test from "node:test";
import assert from "node:assert/strict";
import { annualSum, autoItems } from "../src/lib/stocks/promiseAuto.ts";
import { scoreItem } from "../src/lib/stocks/promises.ts";
const rows = ["03-31", "06-30", "09-30", "12-31"].map((d) => ({ date: `2025-${d}`, v: { rev: 2.5e12, ni: 3e11 } }));
const P = (o) => ({ metric: "Pendapatan", kind: "min", target: 11e12, targetHigh: null, unit: "Rp", year: 2025, yearAssumed: false, quote: "target pendapatan Rp11 triliun", docTitle: "Paparan Publik 2025", docKind: "paparan", docAt: Date.UTC(2025, 5, 1), docUrl: "u", ...o });
test("jumlah tahunan butuh 4 kuartal lengkap", () => { assert.equal(annualSum(rows, "rev", 2025), 1e13); assert.equal(annualSum(rows.slice(0, 3), "rev", 2025), null); });
test("realisasi dicocokkan otomatis dan dinilai; metrik tanpa data tetap kosong", () => {
  const it = autoItems("AAAA", [P({}), P({ metric: "Dividen", target: 5e11 })], rows);
  assert.equal(it[0].actual, 1e13); assert.equal(scoreItem(it[0]).score < 100, true); assert.equal(it[1].actual, null);
});
test("satuan tidak cocok (rasio ekstrem) tidak dinilai", () => { assert.equal(autoItems("AAAA", [P({ target: 1e8 })], rows)[0].actual, null); });
test("duplikat metrik-tahun diambil dari dokumen terbaru", () => { const it = autoItems("AAAA", [P({ docAt: 1 }), P({ docAt: 2, target: 12e12 })], rows); assert.equal(it.length, 1); assert.equal(it[0].target, 12e12); });
