import test from "node:test";
import assert from "node:assert/strict";
import { flowStats, parseDate, parseSummary } from "../src/lib/stocks/flow.ts";
import { readCsv } from "../src/lib/stocks/sheet.ts";

const HEAD = ["Kode Saham", "Nama Perusahaan", "Sebelumnya", "Penutupan", "Volume", "Nilai", "Frekuensi", "Foreign Sell", "Foreign Buy", "Non Regular Volume", "Non Regular Value", "Tradeble Shares"];
const table = (o = {}) => [HEAD, ["AAAA", "A", o.prev ?? 100, o.close ?? 101, 1000, o.value ?? 100000, 10, o.sell ?? 100, o.buy ?? 300, 0, 0, 10000]];
const days = (n, last = {}) => Array.from({ length: n }, (_, i) => parseSummary(table(i === n - 1 ? last : {}), `Ringkasan Saham-202612${String(i + 1).padStart(2, "0")}.xlsx`));

test("tanggal dari nama berkas dan format Indonesia", () => {
  assert.equal(days(1)[0].date, "2026-12-01");
  assert.equal(parseDate("18 Des 2026"), "2026-12-18");
  assert.equal(parseDate(46374), "2026-12-18");
});

test("kolom wajib yang hilang ditolak dengan pesan jelas", () => {
  assert.throws(() => parseSummary([["Kode Saham", "Volume"], ["AAAA", 1]], "x-20261201.csv"), /Kolom tidak ditemukan/);
});

test("CSV berkutip dengan pemisah ribuan", () => {
  const csv = `${HEAD.join(",")}\nAAAA,"PT A, Tbk",100,101,"1,000","100,000",10,100,300,0,0,"10,000"`;
  const d = parseSummary(readCsv(csv), "r-20261201.csv");
  assert.deepEqual([d.rows[0].volume, d.rows[0].tradable], [1000, 10000]);
});

test("akumulasi diam-diam, taksiran neto, beruntun", () => {
  const [s] = flowStats(days(3), 1);
  assert.equal(s.netValue, 20000);
  assert.equal(s.netRatio, 0.2);
  assert.equal(s.streak, 3);
  assert.deepEqual(s.signals, ["Akumulasi diam-diam"]);
  assert.equal(s.bigTrade, null);
});

test("jual saat harga naik dan transaksi membesar setelah riwayat cukup", () => {
  const [s] = flowStats(days(7, { close: 110, sell: 500, buy: 100, value: 300000 }), 1);
  assert.equal(s.streak, -1);
  assert.equal(s.bigTrade, 3);
  assert.deepEqual(s.signals, ["Jual saat harga naik", "Transaksi membesar"]);
});
