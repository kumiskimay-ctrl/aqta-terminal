import test from "node:test";
import assert from "node:assert/strict";
import { parseIdxAnnouncements, wibYmd } from "../src/lib/stocks/idxParse.ts";
import { batchPrompt, isRoutine, parseBatch, routineAnalysis } from "../src/lib/stocks/newsAi.ts";

const known = new Set(["BBCA", "TLKM", "INET", "OMED"]);
const body = {
  Replies: [
    { pengumuman: { Kode_Emiten: "INET ", JudulPengumuman: "Informasi material: perubahan target waktu penggunaan dana Sukuk", TglPengumuman: "2026-12-21T15:54:59", PerihalPengumuman: "Penggunaan dana", Id2: "x1" }, attachments: [{ FullSavePath: "/StaticData/NewsAndAnnouncement/ANNOUNCEMENTSTOCK/From_EREP/202612/a.pdf" }] },
    { pengumuman: { Kode_Emiten: "OMED", JudulPengumuman: "Laporan kepemilikan saham OMED (KSEI)", TglPengumuman: "2026-12-21T16:05:48" }, attachments: [] },
    { pengumuman: { Kode_Emiten: "ZZZZ", JudulPengumuman: "", TglPengumuman: "bukan tanggal" } },
  ],
};

test("parseIdxAnnouncements: kode, tautan, waktu WIB, topik; entri rusak dilewati", () => {
  const r = parseIdxAnnouncements(body, known);
  assert.equal(r.length, 2);
  assert.equal(r[0].code, "INET");
  assert.deepEqual(r[0].tickers, ["INET"]);
  assert.equal(r[0].kind, "idx");
  assert.equal(r[0].link, "https://www.idx.co.id/StaticData/NewsAndAnnouncement/ANNOUNCEMENTSTOCK/From_EREP/202612/a.pdf");
  assert.equal(r[0].at, Date.parse("2026-12-21T15:54:59+07:00"));
  assert.ok(r[0].topics.includes("Keterbukaan IDX"));
  assert.match(r[1].link, /keterbukaan-informasi\/#x1|keterbukaan-informasi\/#OMED-/);
  assert.ok(isRoutine(r[1]) && !isRoutine(r[0]));
  assert.throws(() => parseIdxAnnouncements({ x: 1 }, known));
  assert.equal(wibYmd(Date.parse("2026-12-21T18:00:00Z")), "20261222"); // 01:00 WIB hari berikutnya
});

test("routineAnalysis tanpa AI", () => {
  const [, om] = parseIdxAnnouncements(body, known);
  const a = routineAnalysis(om);
  assert.equal(a.model, "aturan");
  assert.equal(a.sentimen, "netral");
  assert.equal(a.saham[0].kode, "OMED");
});

const items = [
  { title: "IHSG menguat 6,54 poin ke 5.198", link: "l1", source: "A", at: 1, topics: [], tickers: [], summary: "" },
  { title: "BBCA bagi dividen Rp100 per saham", link: "l2", source: "A", at: 2, topics: ["Dividen"], tickers: ["BBCA"], summary: "" },
  { title: "Berita ketiga", link: "l3", source: "A", at: 3, topics: [], tickers: [], summary: "" },
];
const good = (id, extra = {}) => ({ id, ringkasan: "Ringkasan singkat.", sentimen: "positif", sentimen_alasan: "Karena menguat.", materialitas: "sedang", jenis: "Makro", saham: [{ kode: "BBCA", alasan: "Disebut." }], dampak: ["Bisa menopang pasar."], risiko: [], keyakinan: "sedang", ...extra });

test("batchPrompt memberi id a1..aN dan menandai data sebagai item", () => {
  const p = batchPrompt(items);
  assert.match(p, /ANALISIS BERITA MASSAL/);
  assert.match(p, /"id":"a1"/);
  assert.match(p, /"id":"a3"/);
});

test("parseBatch: valid diterima, kode asing dibuang, angka rekaan dan janji untung ditolak", () => {
  const txt = "```json\n" + JSON.stringify([
    good("a1", { saham: [{ kode: "BBCA", alasan: "x" }, { kode: "FAKE", alasan: "y" }, { kode: "TLKM", alasan: "z" }] }),
    good("a2", { ringkasan: "Dividen Rp100 per saham." }),
    good("a3", { ringkasan: "Laba naik 777%." }),
    good("a9"),
    good("a1x"),
  ]) + "\n```";
  const m = parseBatch(txt, items, known, "m", 5);
  assert.deepEqual([...m.keys()].sort(), ["a1", "a2"]);
  assert.deepEqual(m.get("a1").saham.map((s) => s.kode), ["BBCA", "TLKM"]);
  assert.equal(m.get("a1").model, "m");
  assert.equal(m.get("a2").sentimen, "positif");
  const bad = parseBatch(JSON.stringify([good("a1", { dampak: ["Saham ini pasti untung besar", "Dampak wajar."], risiko: ["Risiko 99% tinggi"] })]), items, known, "m");
  assert.deepEqual(bad.get("a1").dampak, ["Dampak wajar."]);
  assert.deepEqual(bad.get("a1").risiko, []);
});

test("parseBatch: nilai di luar enum dinormalkan, JSON rusak -> kosong", () => {
  const m = parseBatch(JSON.stringify([good("a1", { sentimen: "ngaco", materialitas: "??", keyakinan: "kuat" })]), items, known, "m");
  assert.equal(m.get("a1").sentimen, "netral");
  assert.equal(m.get("a1").materialitas, "rendah");
  assert.equal(m.get("a1").keyakinan, "rendah");
  assert.equal(parseBatch("bukan json", items, known, "m").size, 0);
  assert.equal(parseBatch("[{rusak", items, known, "m").size, 0);
});
