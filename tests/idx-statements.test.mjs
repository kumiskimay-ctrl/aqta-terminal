import test from "node:test";
import assert from "node:assert/strict";
import { buildQuarterly, sanitizeFs, wantedPeriods } from "../src/lib/stocks/idxStatements.ts";
const f = (end, pend, ye, is, pi, bs, bp, cfo = [0, 0]) => ({ code: "AAAA", end, pend, yeprev: ye, currency: "Rupiah / IDR", industry: "x", is: { cur: { rev: is, ni: is / 10 }, pri: { rev: pi, ni: pi / 10 } }, cf: { cur: { cfo: cfo[0], capex: 5 }, pri: { cfo: cfo[1] } }, bs: { cur: { assets: bs, equity: bs / 2 }, pri: { assets: bp } } });
test("kuartal = selisih kumulatif; Q4 dari tahunan dikurangi 9 bulan tahun sebelumnya", () => {
  const files = [f("2026-09-30", "2025-09-30", "2025-12-31", 900, 750, 1000, 900, [90, 60]), f("2026-06-30", "2025-06-30", "2025-12-31", 580, 480, 980, 900), f("2026-03-31", "2025-03-31", "2025-12-31", 300, 240, 960, 900), f("2025-12-31", "2024-12-31", "2024-12-31", 1050, 900, 900, 800)];
  const q = buildQuarterly(files), by = Object.fromEntries(q.map((r) => [r.date, r]));
  assert.equal(by["2026-03-31"].v.rev, 300); assert.equal(by["2026-06-30"].v.rev, 280); assert.equal(by["2026-09-30"].v.rev, 320);
  assert.equal(by["2025-09-30"].v.rev, 750 - 480); assert.equal(by["2025-12-31"].v.rev, 1050 - 750);
  assert.equal(by["2025-12-31"].v.assets, 900); assert.equal(by["2026-09-30"].v.assets, 1000); assert.equal(q[0].date, "2026-09-30");
});
test("kuartal yang kumulatif pendampingnya tidak ada tidak dibuat (tidak dikarang)", () => {
  const q = buildQuarterly([f("2026-09-30", "2025-09-30", "2025-12-31", 900, 750, 1000, 900)]); const by = Object.fromEntries(q.map((r) => [r.date, r]));
  assert.equal(by["2026-09-30"]?.v.rev, undefined); assert.equal(by["2026-09-30"].v.assets, 1000);
});
test("mata uang selain rupiah dan bentuk tidak valid ditolak", () => {
  assert.equal(sanitizeFs({ ...f("2026-09-30", "2025-09-30", "2025-12-31", 1, 1, 1, 1), currency: "US Dollar / USD" }), null);
  assert.equal(sanitizeFs({ code: "bad" }), null); assert.ok(sanitizeFs(f("2026-09-30", "2025-09-30", "2025-12-31", 1, 1, 1, 1)));
});
test("periode yang dicari: empat kuartal terbaru yang wajar sudah terbit", () => {
  const w = wantedPeriods(Date.UTC(2026, 11, 22)); assert.deepEqual(w.map((x) => x.per + x.year), ["tw32026", "tw22026", "tw12026", "audit2025"]);
  assert.equal(wantedPeriods(Date.UTC(2026, 9, 20))[0].per, "tw2");
});
