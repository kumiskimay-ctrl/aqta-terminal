import test from "node:test";
import assert from "node:assert/strict";
import { verdict } from "../src/lib/stocks/verdict.ts";
const base = { code: "TEST", price: 1000, sector: "A", pe: null, pb: null, dy: null, secPe: null, secPb: null, dcfUpside: null, checks: null, altmanZone: null, piotroski: null, regime: null, rsi: null, pos52: null, m1: null, m3: null, rating: null, vol60: null, maxDD: null, avgValue: null, foreignNetPct: null, signal: null, ownerUp: 0, ownerDown: 0, stratBeat: null, compositeRank: null, compositeVerdict: null, support: null, resistance: null, sma200: null };
test("semua dimensi positif = Condong positif, skor > 50", () => {
  const v = verdict({ ...base, pe: 8, secPe: 14, pb: 0.8, secPb: 1.5, dcfUpside: 0.4, checks: [{ level: "ok", name: "a" }, { level: "ok", name: "b" }, { level: "ok", name: "c" }], regime: "Uptrend kuat", vol60: 0.2, avgValue: 5e10, foreignNetPct: 0.05, signal: "Akumulasi", ownerUp: 2, ownerDown: 0, stratBeat: { beat: 3, total: 3 } });
  assert.equal(v.stance, "Condong positif"); assert.ok(v.score > 60); assert.ok(v.positives.length > 0);
});
test("semua dimensi negatif = Condong negatif dan risiko terisi", () => {
  const v = verdict({ ...base, pe: -3, checks: [{ level: "bad", name: "x" }, { level: "bad", name: "y" }, { level: "bad", name: "z" }], altmanZone: "distress", regime: "Downtrend kuat", vol60: 0.8, maxDD: 0.6, avgValue: 5e8, foreignNetPct: -0.05, signal: "Distribusi", ownerUp: 0, ownerDown: 2, stratBeat: { beat: 0, total: 3 } });
  assert.equal(v.stance, "Condong negatif"); assert.ok(v.risks.length > 0); assert.ok(v.score < 40);
});
test("data sedikit = Data belum cukup, bukan tebakan", () => {
  const v = verdict({ ...base, regime: "Uptrend" }); assert.equal(v.stance, "Data belum cukup"); assert.ok(v.coverage < 0.45);
  assert.equal(verdict(base).avg, null);
});
test("sinyal bertentangan ditandai conflict", () => {
  const v = verdict({ ...base, pe: 8, secPe: 14, regime: "Downtrend kuat", avgValue: 5e10, vol60: 0.2, foreignNetPct: 0, checks: [{ level: "ok", name: "a" }, { level: "ok", name: "b" }, { level: "ok", name: "c" }] });
  assert.equal(v.conflict, true);
});

test("pertumbuhan kinerja: berbalik rugi=turun, naik berturut=naik", () => {
  const up = verdict({ ...base, growth: { revYoY: 0.2, niYoY: 0.4, turnaround: null, streakUp: 3, nmDelta: 0.02 } }).dims.find((d) => d.id === "growth");
  const dn = verdict({ ...base, growth: { revYoY: -0.2, niYoY: null, turnaround: "laba→rugi", streakUp: 0, nmDelta: -0.03 } }).dims.find((d) => d.id === "growth");
  assert.ok(up.score > 0.8); assert.ok(dn.score < -1); assert.equal(verdict(base).dims.find((d) => d.id === "growth").score, null);
});
