import test from "node:test";
import assert from "node:assert/strict";
import { clashesWithUnified, planDir, toUnifiedRow, unifiedRank } from "@/lib/signal";
import { buildPlan } from "@/lib/plan/engine";

const cons = (final, over = {}) => ({ final, status: "selaras", grade: "kuat", headline: "h", lean: final, confidence: 70, engines: { tech: null, quant: null }, reasons: [], conflict: null, actions: [], caveats: [], context: null, ...over });

test("toUnifiedRow membawa verdict apa adanya", () => {
  const r = toUnifiedRow("BTC", 65000, 1, cons("LONG"));
  assert.deepEqual([r.coin, r.final, r.price, r.confidence], ["BTC", "LONG", 65000, 70]);
});

test("bentrok: beli saat verdict bukan LONG, jual/hindari saat verdict LONG, tunggu tidak pernah", () => {
  assert.equal(clashesWithUnified("WAIT", "beli"), true);
  assert.equal(clashesWithUnified("SHORT", "beli-kecil"), true);
  assert.equal(clashesWithUnified("LONG", "beli"), false);
  assert.equal(clashesWithUnified("LONG", "jual"), true);
  assert.equal(clashesWithUnified("LONG", "hindari"), true);
  assert.equal(clashesWithUnified("SHORT", "jual"), false);
  assert.equal(clashesWithUnified("WAIT", "tunggu"), false);
  assert.equal(clashesWithUnified(null, "beli"), false);
  assert.equal(planDir("beli-kecil"), "LONG");
  assert.equal(planDir("hindari"), "WAIT");
});

test("peringkat: arah dengan bukti kuat di atas WAIT; tanpa data paling bawah", () => {
  const long = unifiedRank({ final: "LONG", grade: "kuat", confidence: 80 });
  const weak = unifiedRank({ final: "SHORT", grade: "lemah", confidence: 40 });
  const wait = unifiedRank({ final: "WAIT", grade: "tidak-ada", confidence: null });
  assert.ok(long > weak && weak > wait && wait > unifiedRank(undefined));
});

test("veto verdict terpadu mengubah sinyal beli menjadi tunggu pada semua gaya", () => {
  const bars = Array.from({ length: 260 }, (_, i) => { const c = 100 + i * 0.6 + Math.sin(i / 5); return { t: i * 86400, o: c - 0.3, h: c + 1, l: c - 1, c, v: 1e6 }; });
  const free = buildPlan(bars, { canShort: true });
  assert.ok(["beli", "beli-kecil"].includes(free.signal.id), `harus beli dulu, dapat ${free.signal.id}`);
  const held = buildPlan(bars, { canShort: true, vetoes: [{ text: "verdict terpadu WAIT", styles: ["harian", "swing", "panjang"] }] });
  for (const st of ["harian", "swing", "panjang"]) assert.ok(!["beli", "beli-kecil"].includes(held.byStyle[st].signal.id), st);
});
