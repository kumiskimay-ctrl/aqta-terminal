import test from "node:test";
import assert from "node:assert/strict";
import { buildPanel } from "../src/lib/stocks/factorLab.ts";
import { wilson, stats, ruin, positionSize, breakEvenWinRate, runWinRateLab, trigger } from "../src/lib/stocks/winRateLab.ts";

function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
function make(n, days, plant, drift = 0.0004) {
  const r = rng(77), t0 = 1_600_000_000;
  return Array.from({ length: n }, (_, k) => {
    const c = [1000], vol = [1e7]; const t = [t0];
    for (let i = 1; i < days; i++) {
      let ret = drift + gauss(r) * 0.018;
      if (plant && i > 215 && trigger("oversold", c, vol, i - 2) ) ret = 0.05; // sinyal di hari i-2, masuk di penutupan i-1, lonjakan di hari i
      c.push(c[i - 1] * (1 + ret)); vol.push(1e7 * (1 + r())); t.push(t0 + i * 86400);
    }
    return { code: "S" + String(k).padStart(3, "0"), sector: "A", t, c, adj: c, vol };
  });
}
test("Wilson: 5 dari 5 menang batas bawahnya jauh di bawah 100%", () => { const w = wilson(5, 5); assert.ok(w.lo < 0.6 && w.hi === 1); const b = wilson(600, 1000); assert.ok(b.lo > 0.56 && b.hi < 0.63); });
test("statistik: win rate, impas, ekspektasi, rentetan rugi", () => {
  const s = stats([0.1, -0.05, 0.1, -0.05, -0.05, 0.1]); assert.equal(s.winRate, 0.5); assert.ok(Math.abs(s.breakEven - 1 / 3) < 1e-9); assert.ok(s.expectancy > 0); assert.equal(s.maxLossStreak, 2);
});
test("win rate tinggi tetap bisa rugi bila rugi rata-rata lebih besar", () => { const s = stats([...Array(9).fill(0.01), -0.2]); assert.equal(s.winRate, 0.9); assert.ok(s.expectancy < 0); assert.ok(s.profitFactor < 1); });
test("kalkulator posisi: lot dibulatkan ke bawah dan risiko tidak melebihi batas", () => {
  const p = positionSize(100_000_000, 0.01, 1000, 930); assert.ok(p.lots > 0 && p.riskPctReal <= 0.01 + 1e-9); assert.equal(positionSize(1, 0.01, 1000, 1100), null); assert.equal(breakEvenWinRate(2, 1), 1 / 3);
});
test("risiko kebangkrutan: hasil buruk menghasilkan peluang drawdown tinggi", () => { const bad = ruin([...Array(40).fill(-0.07), ...Array(10).fill(0.03)], 0.02, 0.07); const good = ruin([...Array(40).fill(0.03), ...Array(10).fill(-0.07)], 0.02, 0.07); assert.ok(bad.pDD30 > good.pDD30); });
test("jalan acak: tidak ada setup yang dinyatakan edge terbukti", () => {
  const r = runWinRateLab(buildPanel(make(60, 1500, false))); assert.ok(r.results.every((x) => x.verdict !== "edge terbukti"), r.results.map((x) => x.verdict).join());
  assert.ok(r.honesty.some((h) => h.includes("100%")));
});
test("edge yang ditanam pada setup jenuh jual terdeteksi", () => {
  const r = runWinRateLab(buildPanel(make(60, 1500, true))); const o = r.results.find((x) => x.id === "oversold");
  assert.ok(o.oos.n >= 40, `n=${o.oos.n}`); assert.ok(o.oos.winRate > 0.8, `wr=${o.oos.winRate}`); assert.equal(o.verdict, "edge terbukti", o.reason);
});

test("pasar naik kuat tanpa keunggulan sinyal: tidak ada setup dinyatakan edge (pembanding menyerap tren)", () => {
  const r = runWinRateLab(buildPanel(make(60, 1500, false, 0.002)));
  assert.ok(r.results.every((x) => x.verdict !== "edge terbukti"), r.results.map((x) => `${x.id}:${x.verdict}:${x.excess}`).join());
  assert.ok(r.results.every((x) => Number.isFinite(x.base.expectancy) && x.base.expectancy > 0.005));
});
test("edge yang ditanam: keunggulan di atas pembanding positif dan ada kelompok waktu", () => {
  const o = runWinRateLab(buildPanel(make(60, 1500, true))).results.find((x) => x.id === "oversold");
  assert.ok(o.excess > 0.02 && o.clusters >= 8, `excess=${o.excess} clusters=${o.clusters}`);
});

import { runSetup } from "../src/lib/stocks/winRateLab.ts";
test("tidak mengintip: lonjakan pada hari persis setelah sinyal tidak ikut terhitung (masuk di penutupan hari berikutnya)", () => {
  // Lonjakan +5% hanya pada hari sinyal+1: entri di penutupan hari itu sudah melewatinya.
  const rr = rng(77), t0 = 1_600_000_000;
  const mk = (jump) => Array.from({ length: 40 }, (_, k) => { const c = [1000], vol = [1e7], t = [t0]; for (let i = 1; i < 1500; i++) { let ret = 0.0004 + gauss(rr) * 0.018; if (jump && i > 215 && trigger("oversold", c, vol, i - 1)) ret = 0.05; c.push(c[i - 1] * (1 + ret)); vol.push(1e7 * (1 + rr())); t.push(t0 + i * 86400); } return { code: "S" + String(k).padStart(3, "0"), sector: "A", t, c, adj: c, vol }; });
  const T = runSetup(buildPanel(mk(true)), "oversold");
  const avg = T.reduce((s, x) => s + x.ret, 0) / T.length;
  assert.ok(T.length > 50 && avg < 0.02, `n=${T.length} avg=${avg}`);
});
