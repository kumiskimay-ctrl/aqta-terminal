import "./_register.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const { summaryJsonToDay, isTradingDay, packDay, unpackDay, weekdaysBack, todayReady } = await import("../src/lib/stocks/flowAuto.ts");
const { flowStats } = await import("../src/lib/stocks/flow.ts");

const rec = (code, o = {}) => ({ No: 1, StockCode: code, StockName: code, Previous: 1000, OpenPrice: 1000, Close: 1010, Volume: 1_000_000, Value: 1_010_000_000, Frequency: 500, ForeignSell: 100_000, ForeignBuy: 300_000, NonRegularVolume: 0, NonRegularValue: 0, TradebleShares: 5_000_000_000, ...o });
const big = (n = 120) => Array.from({ length: n }, (_, i) => rec(String.fromCharCode(65 + (i % 26)) + String.fromCharCode(65 + ((i / 26) | 0) % 26) + "XY"));

test("JSON IDX -> Day lewat parser yang sama dengan unggahan", () => {
  const d = summaryJsonToDay({ data: big(120) }, "20261218");
  assert.equal(d.date, "2026-12-18");
  assert.equal(d.rows.length, 120);
  const r = d.rows[0];
  assert.equal(r.fBuy, 300_000);
  assert.equal(r.fSell, 100_000);
  assert.equal(r.tradable, 5_000_000_000);
  assert.ok(isTradingDay(d));
});

test("respons rusak atau kosong ditolak dengan alasan jelas", () => {
  assert.throws(() => summaryJsonToDay({ nope: 1 }, "20261218"), /tidak dikenali/);
  assert.throws(() => summaryJsonToDay({ data: [] }, "20261218"), /kosong/);
  assert.throws(() => summaryJsonToDay({ data: [{ Foo: 1 }] }, "20261218"), /Kode Saham/);
});

test("hari libur: sedikit saham atau tanpa volume bukan hari bursa", () => {
  assert.equal(isTradingDay(summaryJsonToDay({ data: big(120).map((r) => ({ ...r, Volume: 0 })) }, "20261225")), false);
  assert.equal(isTradingDay(summaryJsonToDay({ data: big(20) }, "20261225")), false);
});

test("pack/unpack bolak-balik tanpa kehilangan angka", () => {
  const d = summaryJsonToDay({ data: big(130) }, "20261218");
  assert.deepEqual(unpackDay(packDay(d)), d);
});

test("hasil otomatis langsung bisa dihitung flowStats", () => {
  const days = [1, 2, 3, 4, 5, 6, 7].map((i) => summaryJsonToDay({ data: big(120).map((r) => ({ ...r })) }, `2026120${i}`));
  const s = flowStats(days, 5);
  assert.equal(s.length, 120);
  assert.ok(s[0].netValue > 0);
  assert.ok(s[0].netRatio > 0.05);
});

test("weekdaysBack: hanya Senin-Jumat, terbaru dulu, hari ini opsional", () => {
  const mon = Date.parse("2026-12-21T10:00:00+07:00"); // Senin
  const withToday = weekdaysBack(mon, 7, true);
  assert.equal(withToday[0], "2026-12-21");
  assert.ok(!withToday.includes("2026-12-20") && !withToday.includes("2026-12-19"));
  assert.equal(weekdaysBack(mon, 7, false)[0], "2026-12-18");
});

test("hari ini baru siap setelah 16.45 WIB", () => {
  assert.equal(todayReady(Date.parse("2026-12-21T16:44:00+07:00")), false);
  assert.equal(todayReady(Date.parse("2026-12-21T16:45:00+07:00")), true);
});
