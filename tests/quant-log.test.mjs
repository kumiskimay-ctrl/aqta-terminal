import test from "node:test";
import assert from "node:assert/strict";
import { summarize, upsertLog, withDeltas } from "@/lib/quantLog";

const rep = (at, sharpe, over = {}) => ({
  version: "t", at, request: { strategy: "tsmom", coin: "BTC", coinB: "ETH", feeBps: 5, slipBps: 2 },
  oos: { sharpe, sortino: 1, maxDrawdown: -0.2, profitFactor: 1.4, winRate: 0.5, expectancy: 0.001, trades: 40, turnoverPerYear: 12, totalReturn: 0.3 },
  verdict: { level: "bukti-lemah" }, span: { from: 0, to: 1, bars: 900 }, dsr: { dsr: 0.6 }, wfo: { stability: 0.7 }, ...over,
});
const D = 86400_000, T0 = Date.UTC(2026, 11, 1, 5);

test("ringkasan memuat metrik OOS dan kunci konfigurasi", () => {
  const r = summarize(rep(T0, 1.2));
  assert.equal(r.oos.sharpe, 1.2); assert.equal(r.key, "tsmom|BTC||5|2"); assert.equal(r.verdict, "bukti-lemah");
});
test("hari sama menimpa, hari lain menambah, dan dibatasi cap", () => {
  let l = upsertLog([], summarize(rep(T0, 1)));
  l = upsertLog(l, summarize(rep(T0 + 3600_000, 2)));
  assert.equal(l.length, 1); assert.equal(l[0].oos.sharpe, 2);
  l = upsertLog(l, summarize(rep(T0 + D, 3)));
  assert.equal(l.length, 2); assert.equal(l[0].oos.sharpe, 3);
  assert.equal(upsertLog(l, summarize(rep(T0 + 2 * D, 4)), 2).length, 2);
});
test("selisih Sharpe dibanding uji sebelumnya untuk konfigurasi yang sama", () => {
  let l = upsertLog([], summarize(rep(T0, 1.0)));
  l = upsertLog(l, summarize(rep(T0 + D, 0.4)));
  const v = withDeltas(l);
  assert.ok(Math.abs(v[0].dSharpe + 0.6) < 1e-9); assert.equal(v[1].dSharpe, null);
});
test("tanpa metrik OOS tidak gagal", () => {
  const r = summarize(rep(T0, 1, { oos: null }));
  assert.equal(r.oos, null);
  assert.equal(withDeltas([r])[0].dSharpe, null);
});
