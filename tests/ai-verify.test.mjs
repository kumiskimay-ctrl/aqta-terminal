import assert from "node:assert/strict";
import { parseAnalysis, verifyAnalysis, numbersOk, corpusOf } from "../src/server/ai/verify.ts";
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok", name); };
const packet = { feature: "x", version: "v", asOf: 1, sources: [{ id: "idx", label: "Screener 21 Des 2026", at: 1766300000000 }], facts: { saham: { harga: 9250, per: 14.3, perubahan: -3.2, dy: 4.15 } }, gaps: ["tertunda 10 menit"] };
const C = corpusOf(packet);
t("angka ada di data lolos (format ID, pembulatan awalan)", () => { assert.ok(numbersOk("Harga 9.250", C)); assert.ok(numbersOk("PER 14,3 kali", C)); assert.ok(numbersOk("turun 3,2%", C)); assert.ok(numbersOk("yield sekitar 4,1%", C)); assert.ok(numbersOk("angka satu digit 7 diabaikan", C)); });
t("angka karangan ditolak", () => { assert.ok(!numbersOk("Laba naik 777%", C)); assert.ok(!numbersOk("target harga 12.000", C)); assert.ok(!numbersOk("PER 14,9", C)); });
t("parse: JSON di dalam teks, tipe dipaksa, panjang dibatasi", () => { const a = parseAnalysis('Berikut:\n```json\n{"judul":"J","ringkasan":"R","fakta":[{"t":"a","src":["idx"]},{"t":""}],"prediksi":[{"t":"p","keyakinan":"aneh","syarat":"s"}],"risiko":["r",5],"celah_data":[]}\n```'); assert.equal(a.fakta.length, 1); assert.equal(a.prediksi[0].keyakinan, "rendah"); assert.deepEqual(a.risiko, ["r"]); });
t("parse: bukan JSON => null", () => { assert.equal(parseAnalysis("halo"), null); assert.equal(parseAnalysis("{rusak"), null); assert.equal(parseAnalysis('{"judul":"x"}'), null); });
t("verify: buang fakta tanpa sumber sah, angka karangan, dan janji untung", () => {
  const a = parseAnalysis(JSON.stringify({ judul: "Analisis", ringkasan: "Harga 9.250 turun 3,2%", fakta: [{ t: "Harga 9.250", src: ["idx"] }, { t: "Harga 9.250", src: ["zzz"] }, { t: "Harga 9.250", src: [] }, { t: "Laba naik 777%", src: ["idx"] }, { t: "Saham ini pasti untung", src: ["idx"] }], interpretasi: [{ t: "Valuasi wajar", alasan: "PER 14,3" }, { t: "Tanpa alasan", alasan: "" }, { t: "Target 50.000", alasan: "tebakan" }], prediksi: [{ t: "Bisa naik", keyakinan: "sedang", syarat: "volume naik" }, { t: "Dijamin naik", keyakinan: "tinggi", syarat: "-" }], risiko: ["Likuiditas"], celah_data: ["tak ada laporan"] }));
  const { analysis, dropped } = verifyAnalysis(a, packet);
  assert.equal(analysis.fakta.length, 1); assert.equal(analysis.interpretasi.length, 1); assert.equal(analysis.prediksi.length, 1);
  assert.equal(dropped, 4 + 2 + 1); assert.ok(analysis.celah_data.includes("tertunda 10 menit") && analysis.celah_data.includes("tak ada laporan"), "celah paket selalu disertakan");
});
t("verify: ringkasan bermasalah diganti", () => { const a = parseAnalysis(JSON.stringify({ judul: "x", ringkasan: "Pasti untung besar 9999%", fakta: [{ t: "ok 9.250", src: ["idx"] }] })); const { analysis } = verifyAnalysis(a, packet); assert.ok(/dibuang/.test(analysis.ringkasan)); });
console.log(`\n${n} tes lolos`);
