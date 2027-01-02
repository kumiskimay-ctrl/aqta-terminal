import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_CONTROL, futuresConfig } from "@/server/bot/config";
import { everTop, features, judgeScanner, scanSignals, testScanner } from "@/server/bot/scan-research";

const H = 3_600_000, T0 = Date.UTC(2023, 0, 1);
function series(n, seed, v = 2e6) {
  let s = seed, p = 100;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: n }, (_, i) => {
    const o = p;
    p *= 1 + 0.004 * Math.sin(i / 300 + seed) + (rnd() - 0.5) * 0.012 + 0.004 * Math.sin(i / 9);
    return { t: T0 + i * H, o, h: Math.max(o, p) * 1.003, l: Math.min(o, p) * 0.997, c: p, v: v * (0.5 + rnd()), tb: v * rnd() };
  });
}
const cfg = futuresConfig({ ...DEFAULT_CONTROL, tf: "1h" });

test("uji pemindai: nilai pada suatu jam tidak berubah oleh data sesudahnya", () => {
  const bars = series(2000, 7);
  const a = features("AAA", bars.slice(0, 1500), cfg), b = features("AAA", bars, cfg);
  for (const i of [200, 777, 1499]) for (const k of ["score", "atr", "h4", "d1", "vol30d"]) assert.equal(a[k][i], b[k][i], `${k}@${i}`);
});

test("uji pemindai: daftar koin dipilih dari volume saat itu, koin mati tetap ikut", () => {
  const day = (from, n, v) => Array.from({ length: n }, (_, i) => ({ t: T0 + (from + i) * 24 * H, o: 1, h: 1, l: 1, c: 1, v, tb: 0 }));
  const picked = everTop({ DEAD: day(0, 100, 900), LIVE: day(0, 400, 500), MID: day(0, 400, 100), SMALL: day(0, 400, 1), NEW: day(380, 20, 1000) }, 2, 12);
  assert.ok(picked.includes("DEAD") && picked.includes("LIVE") && picked.includes("NEW"));
  assert.ok(!picked.includes("SMALL"));
});

test("uji pemindai: tanpa BTC, berjalan utuh dan tidak pernah lulus karena data pendek atau bias", async () => {
  const data = { AAA: series(13000, 3), BBB: series(13000, 11), CCC: series(9000, 5) };
  const feats = Object.fromEntries(Object.entries(data).map(([c, b]) => [c, features(c, b, cfg)]));
  const sig = scanSignals(data, feats, "AAA", cfg);
  assert.ok(Array.isArray(sig(data.AAA[5000].t, {}).decisions));
  const trials = [], logs = [];
  const p = await testScanner(data, (e) => logs.push(e), trials, cfg);
  assert.equal(p.coins, 3);
  assert.equal(p.dead, 1);
  assert.equal(trials.length, 7);
  assert.ok(logs.every((e) => e.family === "Pemindai seluruh koin"));
  const v = judgeScanner(p, trials);
  assert.equal(v.passed, false);
  assert.equal(v.checks.find((c) => c.id === "bias").ok, false);
  assert.equal(v.checks.find((c) => c.id === "data").ok, false);
});
