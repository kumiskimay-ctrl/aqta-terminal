import test from "node:test";
import assert from "node:assert/strict";
import { buildPlan, positionSize, ema, rsi } from "../src/lib/plan/engine.ts";

const mk = (n, f) => Array.from({ length: n }, (_, i) => { const c = f(i); return { t: i * 86400, o: c, h: c * 1.01, l: c * 0.99, c, v: 1000 + (i % 7) * 50 }; });

test("tren naik stabil: outlook naik, sinyal beli atau beli kecil, level berurutan", () => {
  const p = buildPlan(mk(260, (i) => 100 * Math.pow(1.004, i) + Math.sin(i / 3)));
  assert.ok(p);
  assert.equal(p.bias, "Naik");
  assert.ok(["beli", "beli-kecil"].includes(p.signal.id));
  for (const s of ["harian", "swing", "panjang"]) {
    const l = p.plans[s];
    assert.equal(l.dir, "long");
    assert.ok(l.stop < l.entryLo && l.entryHi <= p.price + 1e-9 && l.t1 > l.entryMid && l.t2 > l.t1, s);
    assert.ok(l.rr1 > 0 && l.riskPct > 0);
  }
  assert.ok(p.plans.panjang.riskPct > p.plans.harian.riskPct);
});

test("tren turun: saham tidak diberi sinyal short, kripto boleh", () => {
  const bars = mk(260, (i) => 300 * Math.pow(0.995, i));
  const s = buildPlan(bars, { canShort: false });
  assert.equal(s.bias, "Turun");
  assert.ok(["hindari", "tunggu"].includes(s.signal.id));
  assert.equal(s.plans.swing.dir, "long");
  assert.equal(s.plans.swing.ready, false);
  const k = buildPlan(bars, { canShort: true });
  assert.equal(k.signal.id, "jual");
  assert.equal(k.plans.swing.dir, "short");
  assert.ok(k.plans.swing.stop > k.plans.swing.entryHi && k.plans.swing.t1 < k.plans.swing.entryLo);
});

test("riwayat pendek ditandai terbatas dan keyakinan rendah; kurang dari 30 bar tidak dihitung", () => {
  assert.equal(buildPlan(mk(20, (i) => 100 + i)), null);
  const p = buildPlan(mk(50, (i) => 100 + i));
  assert.equal(p.confidence, "Rendah");
  assert.equal(p.limited, true);
});

test("tilt eksternal menggeser skor", () => {
  const bars = mk(200, (i) => 100 + Math.sin(i / 6) * 3);
  const a = buildPlan(bars).score;
  const b = buildPlan(bars, { tilts: [{ key: "x", label: "x", score: 1, weight: 4, note: "x" }] }).score;
  assert.ok(b > a);
});

test("positionSize menghormati risiko dan modal", () => {
  const s = positionSize(50_000_000, 1, 5000, 4800, 100);
  assert.equal(s.qty, 2300); // risiko Rp500.000 dibagi (selisih 200 + biaya 10) per lembar, dibulatkan ke lot
  assert.ok(s.maxLoss <= 500_000 + 1);
  assert.equal(positionSize(50_000_000, 1, 5000, 5000, 100), null);
  assert.ok(ema([1, 2, 3, 4, 5], 3) > 3 && rsi(Array.from({ length: 30 }, (_, i) => i)) === 100);
});
