import test from "node:test";
import assert from "node:assert/strict";
import { candidatesFrom, credibility, extractPromises, parseNumber, scoreItem } from "../src/lib/stocks/promises.ts";
import { assess, EMPTY_EVIDENCE, levelOf, themeSentences } from "../src/lib/stocks/narrative.ts";

const item = (o) => ({ id: "x", code: "TEST", metric: "Pendapatan", kind: "min", target: 100, targetHigh: null, unit: "Rp", year: 2024, source: {}, actual: null, milestone: null, actualSource: "", revised: null, ...o });
const quiet = { news: 0, planSentences: 0, excessReturn3m: null };
const loud = { news: 5, planSentences: 5, excessReturn3m: 40 };

test("angka format Indonesia dan Inggris", () => {
  assert.equal(parseNumber("1.500"), 1500);
  assert.equal(parseNumber("1,5"), 1.5);
  assert.equal(parseNumber("1.234,5"), 1234.5);
  assert.equal(parseNumber("1,234.5"), 1234.5);
});

test("ekstraksi: capex, rentang pertumbuhan, milestone; realisasi lampau diabaikan", () => {
  const c = extractPromises("Perseroan menargetkan pendapatan tumbuh 10%-15% pada tahun 2025. Capex tahun 2025 dianggarkan sebesar Rp1,5 triliun.\n\nPabrik baru akan beroperasi pada kuartal III 2026. Pendapatan 2023 mencapai Rp9 triliun.", 2025);
  assert.equal(c.length, 3);
  assert.deepEqual([c[0].metric, c[0].target, c[0].targetHigh, c[0].year], ["Pertumbuhan pendapatan", 10, 15, 2025]);
  assert.deepEqual([c[1].metric, c[1].kind, c[1].target, c[1].unit], ["Capex", "tepat", 1.5e12, "Rp"]);
  assert.deepEqual([c[2].kind, c[2].year], ["milestone", 2026]);
});

test("ekstraksi: tahun dan tanggal bukan nilai target", () => {
  assert.equal(candidatesFrom("Kami menargetkan pendapatan lebih baik pada 31 Desember 2025.", 2025).length, 0);
});

test("skor butir: penuh, parsial, maksimal, anggaran, revisi, belum diisi", () => {
  assert.equal(scoreItem(item({ actual: 120 })).score, 100);
  assert.equal(scoreItem(item({ actual: 85 })).score, 50);
  assert.equal(scoreItem(item({ actual: 60 })).score, 0);
  assert.equal(scoreItem(item({ kind: "max", target: 3, actual: 2.5 })).score, 100);
  assert.equal(scoreItem(item({ kind: "tepat", actual: 96 })).score, 100);
  assert.ok(scoreItem(item({ kind: "tepat", actual: 130 })).score < 30);
  assert.equal(scoreItem(item({ actual: 100, revised: 80 })).score, 80);
  assert.equal(scoreItem(item({})), null);
});

test("skor kredibilitas butuh minimal 3 butir dan menghitung yang belum dilaporkan", () => {
  const now = Date.UTC(2026, 11, 1);
  assert.equal(credibility([item({ actual: 100 }), item({ actual: 100 })], now).score, null);
  const c = credibility([item({ actual: 100 }), item({ actual: 100 }), item({ actual: 100, year: 2025 }), item({})], now);
  assert.deepEqual([c.score, c.evaluated, c.unreported, c.byYear.length], [100, 3, 1, 2]);
});

test("narasi: belum diisi bukan berarti nol", () => {
  assert.equal(assess(EMPTY_EVIDENCE, loud).verdict, "Belum cukup diperiksa");
});

test("narasi: tidak ada bisnis + ramai = mendahului; pendapatan besar = nyata", () => {
  const none = { ...EMPTY_EVIDENCE, revenuePct: 0, contractRp: 0, capexPct: 0, capacity: "tidak ada", operations: "tidak ada" };
  assert.equal(assess(none, loud).verdict, "Narasi mendahului bisnis");
  assert.equal(assess(none, quiet).verdict, "Belum terlihat");
  const real = { ...EMPTY_EVIDENCE, revenuePct: 45, operations: "komersial", sources: { revenue: "LT 2025 hal 10", operations: "LT 2025" } };
  assert.equal(assess(real, quiet).verdict, "Eksposur nyata");
  assert.equal(assess({ ...real, sources: {} }, quiet).low, 0);
});

test("narasi: kalimat rencana tidak dihitung realisasi; 'energi' dan 'ai' tidak salah cocok", () => {
  assert.equal(levelOf("Perseroan akan memasok listrik ke data center."), "wacana");
  assert.equal(levelOf("Data center Perseroan telah beroperasi sejak Mei."), "realisasi");
  assert.equal(themeSentences("Kami menilai pasar sebagai peluang besar bagi Perseroan.", "ai").length, 0);
});

test("janji: kalimat bersingkatan Tbk tidak terpotong", () => {
  const c = extractPromises("PT Contoh Tbk. menargetkan laba bersih Rp500 miliar pada 2026.", 2026);
  assert.equal(c.length, 1);
  assert.ok(c[0].quote.startsWith("PT Contoh"));
});

test("janji: Rp/US$ menempel pada angka, dan AI tidak bisa menyisipkan kalimat", async () => {
  const { quotesIn } = await import("../src/lib/stocks/docText.ts");
  assert.equal(candidatesFrom("Perseroan menargetkan penjualan US$2,5 miliar pada 2026.", 2026)[0].target, 2.5e9);
  const doc = "Perseroan menargetkan penjualan\nRp2 triliun pada 2026.";
  assert.deepEqual(quotesIn('{"kalimat":["Perseroan menargetkan penjualan Rp2 triliun pada 2026.","Laba akan naik 90% pada 2026."]}', doc), ["Perseroan menargetkan penjualan Rp2 triliun pada 2026."]);
});
