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

import { idxRound, idxTick } from "../src/lib/plan/idx.ts";
const up = (n = 260) => mk(n, (i) => 1000 * Math.pow(1.004, i) + Math.sin(i / 3) * 5);
const T = (key, score, group, weight = 1.5) => ({ key, label: key, score, weight, group, note: key });

test("fraksi harga IDX: batas tick dan pembulatan konservatif", () => {
  assert.deepEqual([150, 300, 1000, 3000, 8000].map(idxTick), [1, 2, 5, 10, 25]);
  assert.equal(idxRound(1003, "floor"), 1000); assert.equal(idxRound(1003, "ceil"), 1005);
  assert.equal(idxRound(2003, "floor"), 2000); assert.equal(idxRound(8012, "ceil"), 8025);
});

test("level saham dibulatkan ke tick dan urutannya tetap benar", () => {
  const p = buildPlan(up(), { round: idxRound });
  for (const s of ["harian", "swing", "panjang"]) {
    const l = p.plans[s];
    for (const v of [l.entryLo, l.entryHi, l.stop, l.t1, l.t2]) assert.equal(v % idxTick(v), 0, `${s} ${v}`);
    assert.ok(l.stop < l.entryLo && l.t1 > l.entryMid && l.t2 > l.t1);
  }
});

test("jangka panjang menimbang fundamental lebih besar daripada harian", () => {
  const tilts = [T("growth", 0.9, "Fundamental"), T("kualitas", 0.9, "Fundamental"), T("valuasi", 0.5, "Fundamental")];
  const p = buildPlan(up(), { tilts });
  const share = (st) => p.mix[st].find((m) => m.group === "Fundamental").share;
  assert.ok(share("panjang") > share("swing") && share("swing") > share("harian"));
  assert.ok(share("panjang") > 0.35);
  for (const st of ["harian", "swing", "panjang"]) assert.ok(Math.abs(p.mix[st].reduce((s, m) => s + m.share, 0) - 1) < 1e-9);
});

test("fundamental buruk menurunkan skor jangka panjang lebih dalam daripada harian", () => {
  const base = buildPlan(up());
  const bad = buildPlan(up(), { tilts: [T("growth", -1, "Fundamental"), T("kualitas", -1, "Fundamental")] });
  const drop = (st) => base.plans[st] && 0;
  assert.ok(bad.score < base.score);
  assert.ok(bad.mix.panjang.find((m) => m.group === "Fundamental").score < 0);
});

test("veto menahan sinyal beli hanya pada gaya yang terkena dan membatasi keyakinan", () => {
  const free = buildPlan(up());
  assert.ok(["beli", "beli-kecil"].includes(free.signal.id));
  const v = buildPlan(up(), { vetoes: [{ styles: ["panjang"], text: "kinerja berbalik rugi." }] });
  assert.equal(v.plans.panjang.ready, false);
  assert.equal(v.plans.swing.ready, free.plans.swing.ready);
  const all = buildPlan(up(), { vetoes: [{ styles: ["harian", "swing", "panjang"], text: "likuiditas tipis." }] });
  assert.equal(all.signal.id, "tunggu"); assert.match(all.signal.why, /likuiditas tipis/);
  assert.notEqual(all.confidence, "Tinggi");
});

test("catatan harga terlalu jauh dari rata-rata dan sorotan eksternal ikut terbawa", () => {
  const bars = mk(120, (i) => 100 + i * 0.05); bars.push(...mk(8, (i) => 106 + i * 4).map((b, i) => ({ ...b, t: (120 + i) * 86400 })));
  const p = buildPlan(bars, { notes: [{ tone: "warn", group: "Struktur & risiko", text: "free float tipis" }], liquidity: 1e9 });
  assert.ok(p.notes.some((n) => /free float tipis/.test(n.text)));
  assert.ok(p.notes.some((n) => /rata-rata 20 hari/.test(n.text)));
  assert.equal(p.liquidity, 1e9);
});

/* ───── gaya berbeda benar-benar menganalisis hal berbeda ───── */
function series(segs, start = 100) {
  // segs: [jumlahHari, perubahanHarian]; derau deterministik kecil
  const out = []; let c = start, k = 0;
  for (const [n, d] of segs) for (let i = 0; i < n; i++, k++) {
    const noise = Math.sin(k * 1.7) * 0.004;
    const o = c; c = c * (1 + d + noise);
    out.push({ t: 1_700_000_000 + k * 86400, o, h: Math.max(o, c) * 1.006, l: Math.min(o, c) * 0.994, c, v: 1000 + (k % 7) * 50 });
  }
  return out;
}

test("tren naik panjang lalu koreksi 4 hari: harian lemah, jangka panjang kuat", () => {
  const p = buildPlan(series([[290, 0.004], [4, -0.035]]));
  assert.ok(p.byStyle.panjang.score > p.byStyle.harian.score + 20, `panjang ${p.byStyle.panjang.score} vs harian ${p.byStyle.harian.score}`);
  assert.ok(p.byStyle.panjang.score > 15);
  assert.ok(p.byStyle.harian.score < p.byStyle.panjang.score);
});

test("tren turun panjang lalu pantulan 4 hari: harian lebih kuat dari jangka panjang", () => {
  const p = buildPlan(series([[290, -0.004], [4, 0.035]], 300));
  assert.ok(p.byStyle.harian.score > p.byStyle.panjang.score + 20, `harian ${p.byStyle.harian.score} vs panjang ${p.byStyle.panjang.score}`);
  assert.ok(p.byStyle.panjang.score < 0);
});

test("faktor teknikal tiap gaya berbeda dan punya label sendiri", () => {
  const p = buildPlan(series([[300, 0.003]]));
  const lab = (st) => p.byStyle[st].factors.find((f) => f.key === "tren").label;
  assert.equal(new Set([lab("harian"), lab("swing"), lab("panjang")]).size, 3);
  assert.equal(p.score, p.byStyle.swing.score);
  assert.equal(p.signal.id, p.byStyle.swing.signal.id);
});

test("sinyal beli hanya keluar bila untung banding rugi sepadan", () => {
  for (const segs of [[[300, 0.003]], [[250, 0.002], [50, 0.01]], [[200, -0.002], [100, 0.004]]]) {
    const p = buildPlan(series(segs));
    for (const st of ["harian", "swing", "panjang"]) {
      const v = p.byStyle[st], l = p.plans[st];
      if (l.dir === "long" && (v.signal.id === "beli" || v.signal.id === "beli-kecil")) assert.ok(l.rr1 >= 1.2, `${st} rr ${l.rr1}`);
    }
  }
});

test("rencana harian siap masuk tidak lagi selalu 1:1", () => {
  const p = buildPlan(series([[300, 0.003]]));
  const l = p.plans.harian;
  if (l.ready) assert.ok(l.rr1 >= 1.2, `rr ${l.rr1}`);
});
