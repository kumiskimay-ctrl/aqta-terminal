import test from "node:test";
import assert from "node:assert/strict";
import { parseLbre, sanitizeSid } from "../src/lib/stocks/sid.ts";

// Potongan teks nyata laporan BBCA (Nov 2026), diekstrak per halaman lalu digabung.
const BBCA = `Bersama ini PT Bank Central Asia Tbk. menyampaikan Laporan Bulanan Registrasi Pemegang Efek yang berakhir pada akhir bulan November 2026 sebagai berikut:
Jumlah saham Free Float 51.719.917.728 51.727.801.739
Jumlah saham tercatat di Bursa per akhir bulan 122.042.299.500 122.042.299.500
Persentase Saham Free Float 42,38% 42,39%
Keterangan Bulan Sebelumnya Persentase Bulan Ini Persentase
Jumlah Pemegang Saham Nasabah Pemilik SID
Bulan Sebelumnya Bulan Sekarang Perubahan
808.353 776.933 -31.420`;

test("membaca SID, free float, dan bulan laporan", () => {
  const r = parseLbre(BBCA);
  assert.deepEqual(r, { prev: 808353, cur: 776933, ffPct: 42.39, period: "2026-11" });
});
test("tanpa bagian SID hasilnya null, bukan angka karangan", () => {
  assert.equal(parseLbre("Laporan tanpa bagian itu. Persentase Saham Free Float 10,00% 11,00%"), null);
});
test("angka tak masuk akal ditolak", () => {
  assert.equal(parseLbre("Jumlah Pemegang Saham Nasabah Pemilik SID Bulan Sebelumnya Bulan Sekarang Perubahan 1 999.999.999.999 5"), null);
});
test("sanitizeSid menyaring baris rusak dan bulan salah", () => {
  assert.equal(sanitizeSid({ period: "2026-13", rows: [{ c: "BBCA", cur: 1 }] }), null);
  const s = sanitizeSid({ period: "2026-11", rows: [{ c: "BBCA", prev: 2, cur: 3, ff: 42.4 }, { c: "bbca", cur: 3 }, { c: "GOTO", cur: -1 }, { c: "TLKM", cur: 5, prev: "x", ff: 500 }] });
  assert.deepEqual(s.rows, [{ c: "BBCA", prev: 2, cur: 3, ff: 42.4 }, { c: "TLKM", prev: null, cur: 5, ff: null }]);
});

test("format koma sebagai pemisah ribuan (HILL)", () => {
  const r = parseLbre("akhir bulan November 2026 Persentase Saham Free Float 30,68% 30,68% Jumlah Pemegang Saham Nasabah Pemilik SID Bulan Sebelumnya Bulan Sekarang Perubahan 18,648 18,639 -0,009");
  assert.equal(r.cur, 18639); assert.equal(r.prev, 18648); assert.equal(r.ffPct, 30.68);
});
