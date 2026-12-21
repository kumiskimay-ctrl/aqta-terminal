import assert from "node:assert/strict";
import { parseAnalysis, verifyAnalysis } from "../src/server/ai/verify.ts";
const packet = { version: 1, asOf: "2026-12-21", sources: [{ id: "s1" }], facts: { close: 9250, chg: -1.25 }, gaps: ["tanpa laporan keuangan"] };
const a = parseAnalysis('```json\n' + JSON.stringify({
  judul: "BBCA", ringkasan: "Harga 9.250, turun 1,25%.",
  fakta: [{ t: "Penutupan 9.250", src: ["s1"] }, { t: "Laba 45 triliun", src: ["s1"] }, { t: "Tanpa sumber", src: ["x"] }],
  interpretasi: [], prediksi: [{ t: "Dijamin naik", keyakinan: "tinggi", syarat: "-" }],
  risiko: ["Kenaikan tidak dijamin"], celah_data: [],
}) + '\n```');
const r = verifyAnalysis(a, packet);
assert.equal(r.analysis.fakta.length, 1);
assert.equal(r.analysis.prediksi.length, 0);
assert.equal(r.analysis.risiko.length, 1);
assert.equal(r.analysis.ringkasan, "Harga 9.250, turun 1,25%.");
assert.deepEqual(r.analysis.celah_data, ["tanpa laporan keuangan"]);
assert.equal(r.dropped, 3);
assert.equal(parseAnalysis("bukan json"), null);
console.log("ok ai: verifikasi keluaran");
