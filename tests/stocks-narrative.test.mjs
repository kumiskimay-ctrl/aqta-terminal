import "./_register.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const { buildEvidence, digestPages, docKind, docYear, parseIdNumber, percentIn, rupiahIn, fullAnnual } = await import("../src/lib/stocks/narrativeAuto.ts");
const { assess } = await import("../src/lib/stocks/narrative.ts");

const meta = (title, at = 1_700_000_000_000) => ({ url: `https://www.idx.co.id/x/${encodeURIComponent(title)}.pdf`, title, at });
const filler = (n) => Array.from({ length: n }, (_, i) => `Halaman ${i + 1}. ${"Perseroan menjalankan kegiatan usaha sesuai ketentuan yang berlaku. ".repeat(12)}`);

test("angka gaya Indonesia", () => {
  assert.equal(parseIdNumber("1.200,5"), 1200.5);
  assert.equal(parseIdNumber("1,2"), 1.2);
  assert.equal(parseIdNumber("2.500"), 2500);
  assert.equal(parseIdNumber("12,5"), 12.5);
  assert.equal(parseIdNumber("abc"), null);
});

test("rupiah: satuan dikalikan, USD dan nilai kecil diabaikan", () => {
  assert.deepEqual(rupiahIn("senilai Rp 1,2 triliun"), [1.2e12]);
  assert.deepEqual(rupiahIn("Rp850 miliar dan Rp2.500 juta"), [8.5e11, 2.5e9]);
  assert.deepEqual(rupiahIn("sebesar 3 miliar rupiah"), [3e9]);
  assert.deepEqual(rupiahIn("USD 100 juta"), []);
  assert.deepEqual(rupiahIn("biaya Rp 5.000"), []);
});

test("persen", () => {
  assert.deepEqual(percentIn("naik 12,5% dan 8 persen, bukan 250%"), [12.5, 8]);
});

test("jenis dokumen dan tahun", () => {
  assert.equal(docKind("Laporan Tahunan 2025"), "tahunan");
  assert.equal(docKind("Materi Paparan Publik Tahunan"), "paparan");
  assert.equal(docKind("Penyampaian Laporan Keuangan Auditan"), "keuangan");
  assert.equal(docKind("RUPS Luar Biasa"), "lain");
  assert.equal(docYear("Laporan Tahunan 2025"), 2025);
  assert.equal(docYear("Paparan"), null);
});

test("pendapatan: ambil persentase kontribusi, abaikan pertumbuhan dan rencana", () => {
  const d = digestPages(meta("Laporan Tahunan 2025"), [
    "Segmen energi terbarukan berkontribusi 12,5% terhadap total pendapatan konsolidasi. Pendapatan energi terbarukan naik 40% dibandingkan tahun lalu. Perseroan menargetkan energi terbarukan mencapai 30% dari total pendapatan pada 2030.",
  ]);
  const r = buildEvidence("energi", [d]);
  assert.equal(r.evidence.revenuePct, 12.5);
  assert.match(r.evidence.sources.revenue, /Laporan Tahunan 2025, hlm 1/);
  assert.equal(r.status.revenue, "ditemukan");
});

test("pendapatan: bila beberapa kalimat valid, pakai yang terkecil", () => {
  const d = digestPages(meta("Laporan Tahunan 2025"), [
    "Segmen PLTS berkontribusi 18% terhadap total pendapatan konsolidasi. Segmen PLTA berkontribusi 9% terhadap total pendapatan konsolidasi.",
  ]);
  assert.equal(buildEvidence("energi", [d]).evidence.revenuePct, 9);
});

test("kontrak: hanya yang ditandatangani, MoU dan rencana tidak dihitung, nilai unik dijumlah", () => {
  const d = digestPages(meta("Paparan Publik 2025"), [
    "Perseroan telah menandatangani kontrak jual beli listrik PLTS senilai Rp 1,2 triliun dengan PLN. Perseroan memperoleh kontrak PLTS senilai Rp 300 miliar. Perseroan menandatangani MoU PLTB senilai Rp 5 triliun. Perseroan akan menandatangani kontrak PLTA senilai Rp 9 triliun. Perseroan telah menandatangani kontrak jual beli listrik PLTS senilai Rp 1,2 triliun dengan PLN.",
  ]);
  const r = buildEvidence("energi", [d]);
  assert.equal(r.evidence.contractRp, 1.5e12);
  assert.equal(r.status.contract, "ditemukan");
});

test("kapasitas dan operasi: beroperasi mengalahkan konstruksi, rencana dilewati", () => {
  const d = digestPages(meta("Laporan Tahunan 2025"), [
    "PLTS Cirata 145 MW telah beroperasi secara komersial sejak 2023. PLTB 70 MW sedang dalam tahap konstruksi. Perseroan berencana membangun PLTS 500 MW di masa depan.",
  ]);
  const r = buildEvidence("energi", [d]);
  assert.equal(r.evidence.capacity, "beroperasi");
  assert.equal(r.evidence.operations, "komersial");
});

test("capex terealisasi butuh kata total dan realisasi", () => {
  const ok = digestPages(meta("Laporan Tahunan 2025"), ["Realisasi belanja modal untuk proyek PLTS mencapai 22% dari total belanja modal."]);
  assert.equal(buildEvidence("energi", [ok]).evidence.capexPct, 22);
  const no = digestPages(meta("Laporan Tahunan 2025"), ["Perseroan mengalokasikan belanja modal PLTS sebesar 40% dari anggaran."]);
  assert.equal(buildEvidence("energi", [no]).evidence.capexPct, null);
});

test("tidak ditemukan tetap null (bukan nol), tidak ada dokumen = tidak dicek", () => {
  const d = digestPages(meta("Paparan Publik 2025"), ["PLTS menjadi salah satu fokus pengembangan usaha Perseroan."]);
  const r = buildEvidence("energi", [d]);
  assert.equal(r.evidence.revenuePct, null);
  assert.equal(r.status.revenue, "tidak ditemukan");
  assert.equal(buildEvidence("energi", []).status.revenue, "tidak dicek");
});

test("nol hanya bila laporan tahunan penuh dibaca dan tema tidak disebut sama sekali", () => {
  const annual = digestPages(meta("Laporan Tahunan 2025"), filler(40));
  assert.ok(fullAnnual([annual]));
  const r = buildEvidence("ai", [annual]);
  assert.equal(r.evidence.revenuePct, 0);
  assert.equal(r.evidence.capacity, "tidak ada");
  assert.equal(r.status.revenue, "tidak ada");
  // laporan pendek / paparan tidak cukup untuk menyimpulkan nol
  const short = digestPages(meta("Laporan Tahunan 2025"), filler(3));
  assert.equal(buildEvidence("ai", [short]).evidence.revenuePct, null);
  const paparan = digestPages(meta("Paparan Publik 2025"), filler(40));
  assert.equal(buildEvidence("ai", [paparan]).evidence.revenuePct, null);
});

test("tiap tema dihitung terpisah dari dokumen yang sama", () => {
  const d = digestPages(meta("Laporan Tahunan 2025"), [
    "Segmen nikel berkontribusi 60% terhadap total pendapatan. Segmen data center berkontribusi 2% terhadap total pendapatan.",
  ]);
  assert.equal(buildEvidence("nikel", [d]).evidence.revenuePct, 60);
  assert.equal(buildEvidence("datacenter", [d]).evidence.revenuePct, 2);
});

test("hasil terhubung ke assess(): bukti otomatis mengisi dimensi dan menghapus status 'belum cukup'", () => {
  const d = digestPages(meta("Laporan Tahunan 2025"), [
    "Segmen PLTS berkontribusi 12% terhadap total pendapatan konsolidasi. Perseroan telah menandatangani kontrak PLTS senilai Rp 1 triliun. PLTS 100 MW telah beroperasi secara komersial.",
  ]);
  const ev = buildEvidence("energi", [d]).evidence;
  const a = assess({ ...ev, annualRevenueRp: 5e12 }, { news: 2, planSentences: 1, excessReturn3m: 11.7 });
  assert.ok(a.checked >= 4);
  assert.notEqual(a.verdict, "Belum cukup diperiksa");
});

test("kalimat bertema dibatasi 30 per tema dan teks penuh tidak disimpan", () => {
  const many = Array.from({ length: 80 }, (_, i) => `Perseroan mengembangkan PLTS tahap ${i + 1} di lokasi berbeda.`).join(" ");
  const d = digestPages(meta("Laporan Tahunan 2025"), [many]);
  assert.equal(d.hits.energi.length, 30);
  assert.ok(!("text" in d));
});
