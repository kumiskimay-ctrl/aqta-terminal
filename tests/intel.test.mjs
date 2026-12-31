import test from "node:test";
import assert from "node:assert/strict";
import { buildIntel, trendOf, returnsByDate, corrAligned } from "../src/lib/intel.ts";

function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
const T0 = Date.UTC(2026, 0, 1) / 1000;
function series(n, seed, drift = 0, common) {
  const r = rng(seed); let p = 100; const t = [], close = [];
  for (let i = 0; i < n; i++) { p *= 1 + drift + gauss(r) * 0.01 + (common ? common[i] : 0); t.push(T0 + i * 86400); close.push(p); }
  return { t, close };
}
const NOW = (T0 + 300 * 86400) * 1000;

test("trendOf: tren naik terdeteksi, data pendek ditolak", () => {
  assert.equal(trendOf(series(30, 1)), null);
  const up = trendOf(series(260, 2, 0.004));
  assert.equal(up.state, "naik"); assert.ok(up.ret1m > 0); assert.ok(up.fromHigh <= 0);
  assert.equal(trendOf(series(260, 3, -0.004)).state, "turun");
});

test("korelasi: seri bersama faktor signifikan, seri independen tidak", () => {
  const r = rng(7); const common = Array.from({ length: 300 }, () => gauss(r) * 0.02);
  const a = returnsByDate(series(300, 11, 0, common)), b = returnsByDate(series(300, 12, 0, common));
  const c = returnsByDate(series(300, 13));
  const ab = corrAligned(a, b, 90); assert.ok(ab.sig && ab.r > 0.5 && ab.n === 90);
  let falsePos = 0;
  for (let k = 0; k < 20; k++) { const x = corrAligned(returnsByDate(series(300, 100 + k)), returnsByDate(series(300, 200 + k)), 90); if (x.sig) falsePos++; }
  assert.ok(falsePos <= 3, `palsu positif ${falsePos}/20 (harapan ~1)`);
  assert.equal(corrAligned(a, new Map(), 90), null);
  assert.ok(c);
});

const empty = { now: NOW, series: {}, crypto: null, fng: null, idx: null };
test("tanpa data: tidak ada rezim, temuan, atau korelasi karangan", () => {
  const o = buildIntel(empty);
  assert.ok(o.regimes.every((r) => r.label === "Data kurang" && r.score == null));
  assert.equal(o.insights.length, 0); assert.equal(o.correlations.length, 0);
  assert.equal(o.overall.label, "Data kurang");
  assert.ok(o.quality.every((q) => q.status === "tidak ada"));
  assert.ok(o.limits.some((l) => /belum di-backtest/.test(l)));
});

const coins = Array.from({ length: 80 }, (_, k) => ({ symbol: k === 0 ? "btc" : "c" + k, rank: k + 1, volume: 5e7, ch24h: 2, ch7d: k % 5 === 0 ? -2 : 6, ch30d: k === 0 ? 10 : 15 }));
test("kripto risk-on vs global risk-off: temuan lengkap (bukti, risiko, alternatif, batal), keyakinan ≤ 80", () => {
  const o = buildIntel({
    ...empty,
    series: { btc: series(300, 1, 0.005), spx: series(300, 2, -0.004), dxy: series(300, 3, 0.004), vix: series(300, 4, 0.01) },
    crypto: { rows: coins, at: NOW }, fng: { value: 70, label: "Greed" },
  });
  assert.equal(o.regimes.find((r) => r.market === "Global").label, "Risk-off");
  assert.equal(o.regimes.find((r) => r.market === "Kripto").label, "Risk-on");
  assert.equal(o.overall.label, "Divergen antar pasar");
  const x = o.insights.find((i) => i.id === "crypto-vs-macro");
  assert.ok(x, "temuan harus ada");
  assert.ok(x.evidence.length >= 3 && x.evidence.every((e) => e.source && e.text));
  assert.ok(x.risks.length && x.alternative && x.invalidation.length && x.timeframe);
  assert.ok(x.confidence >= 10 && x.confidence <= 80);
  assert.match(x.confidenceWhy, /belum di-backtest/);
  assert.ok(o.correlations.some((c) => c.pair === "BTC–S&P 500"));
});

test("anomali: IHSG naik tetapi breadth lemah; data usang diberi label", () => {
  const rows = Array.from({ length: 200 }, (_, k) => ({ ch: k < 50 ? 1 : -1, value: 5e9, sector: "X" }));
  const o = buildIntel({ ...empty, now: NOW + 30 * 86400_000, series: { ihsg: series(300, 5, 0.004) }, idx: { rows, at: NOW, sectors: [] } });
  assert.ok(o.anomalies.some((a) => /breadth harian lemah/.test(a)));
  assert.equal(o.quality.find((q) => q.name === "IHSG (harian)").status, "usang");
});

test("regime kripto memakai funding secara kontrarian", () => {
  const hot = buildIntel({ ...empty, derivs: { fundingMedian: 0.0006, coins: 30, at: NOW } });
  const c = hot.regimes.find((r) => r.market === "Kripto").components.find((x) => x.name === "Funding perpetual");
  assert.ok(c && c.score < -0.5);
  const cold = buildIntel({ ...empty, derivs: { fundingMedian: -0.0004, coins: 30, at: NOW } });
  assert.ok(cold.regimes.find((r) => r.market === "Kripto").components.find((x) => x.name === "Funding perpetual").score > 0.3);
  const few = buildIntel({ ...empty, derivs: { fundingMedian: 0.001, coins: 5, at: NOW } });
  assert.equal(few.regimes.find((r) => r.market === "Kripto").components.length, 0);
});
