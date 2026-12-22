import test from "node:test";
import assert from "node:assert/strict";
import { parseTimeseries, analyzeQuarters, qLabel } from "../src/lib/stocks/quarterly.ts";
const mk = (type, vals) => ({ meta: { type: [type] }, [type]: vals.map(([d, v]) => ({ asOfDate: d, periodType: "3M", reportedValue: { raw: v } })) });
const json = { timeseries: { result: [
  mk("quarterlyTotalRevenue", [["2025-09-30", 100], ["2025-12-31", 110], ["2026-03-31", 120], ["2026-06-30", 130], ["2026-09-30", 150]]),
  mk("quarterlyNetIncome", [["2025-09-30", -10], ["2025-12-31", 5], ["2026-03-31", 12], ["2026-06-30", 18], ["2026-09-30", 30]]),
  mk("quarterlyStockholdersEquity", [["2026-09-30", 200]]),
  { meta: { type: ["quarterlyGrossProfit"] }, quarterlyGrossProfit: [{ asOfDate: "2026-09-30", periodType: "12M", reportedValue: { raw: 1 } }] },
] } };
test("parser: gabung per tanggal, urut terbaru dulu, abaikan non-3M dan nilai rusak", () => {
  const r = parseTimeseries(json); assert.equal(r[0].date, "2026-09-30"); assert.equal(r[0].v.rev, 150); assert.equal(r[0].v.gp, undefined); assert.equal(r.length, 5);
  assert.deepEqual(parseTimeseries({}), []); assert.deepEqual(parseTimeseries(null), []);
});
test("analisis: balik rugi ke laba, naik berturut-turut, kesimpulan positif", () => {
  const a = analyzeQuarters(parseTimeseries(json)); assert.equal(a.turnaround, "rugi→laba"); assert.equal(a.streakUp, 4); assert.ok(Math.abs(a.revYoY - 0.5) < 1e-9);
  assert.ok(a.points.some((p) => p.tone === "bagus")); assert.match(a.conclusion, /membaik/);
});
test("data kurang dari dua kuartal = tidak ada analisis; label kuartal", () => { assert.equal(analyzeQuarters([{ date: "2026-09-30", v: {} }]), null); assert.equal(qLabel("2026-09-30"), "Q3 2026"); });
