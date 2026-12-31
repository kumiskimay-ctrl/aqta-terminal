import test from "node:test";
import assert from "node:assert/strict";
import { buildPanel } from "../src/lib/stocks/factorLab.ts";
import { runEventStudy, findAnalogs, features } from "../src/lib/stocks/eventStudy.ts";

function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
function make(n, days, plant) {
  const r = rng(5), t0 = 1_600_000_000;
  return Array.from({ length: n }, (_, k) => {
    let p = 1000; const t = [], c = [], vol = [];
    let boost = 0;
    for (let i = 0; i < days; i++) {
      const spike = i > 260 && r() < 0.004;
      let ret = gauss(r) * 0.015 + boost;
      boost = 0;
      if (spike) { ret = 0.04; if (plant) boost = 0.02; } // lonjakan lalu drift ikutan bila ditanam
      p *= 1 + ret; t.push(t0 + i * 86400); c.push(p); vol.push((spike ? 5 : 1) * 1e6 * (1 + r() * 0.2));
    }
    return { code: "S" + String(k).padStart(3, "0"), sector: "A", t, c, adj: c, vol };
  });
}
test("event study: tanpa efek ditanam, tidak ada hasil signifikan setelah koreksi", () => {
  const res = runEventStudy(buildPanel(make(60, 1300, false)), { placebo: 100 });
  const v = res.find((e) => e.id === "volspike");
  assert.ok(v.n > 30);
  for (const e of res) for (const s of e.stats) assert.ok(!s.significant || s.n < 30 || s.pAdj < 0.05);
  assert.ok(!v.stats.some((s) => s.significant && s.h >= 20), "palsu positif");
});
test("event study: efek ditanam terdeteksi pada horizon pendek", () => {
  const res = runEventStudy(buildPanel(make(60, 1300, true)), { placebo: 200 });
  const v = res.find((e) => e.id === "volspike");
  const h5 = v.stats.find((s) => s.h === 5);
  assert.ok(h5.mean > 0.005, `mean ${h5.mean}`);
});
test("pencari analog: mengembalikan tetangga berurutan kemiripan dan baseline", () => {
  const px = make(40, 700, false);
  const P = buildPanel(px);
  const t = px[0];
  const a = findAnalogs(P, { code: t.code, adj: t.adj, vol: t.vol, dates: t.t });
  assert.ok(a && a.used > 10 && a.dist.length === 2);
  assert.ok(a.top[0].sim >= a.top[a.top.length - 1].sim);
  assert.ok(Number.isFinite(a.dist[0].baseMean));
  assert.equal(features(t.adj, t.vol, 100), null);
});

test("event study: peristiwa menumpuk di satu tanggal (efek pasar sehari) tidak dinyatakan signifikan", () => {
  // Pada satu hari semua saham anjlok -8% lalu seluruh pasar memantul +3%: itu SATU pengamatan pasar, bukan 60 pengamatan bebas.
  const r = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(5);
  const g = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const days = 1300, crash = 700, mkt = Array.from({ length: days }, (_, i) => g() * 0.01 + (i === crash ? -0.08 : i === crash + 1 ? 0.03 : 0)); // faktor pasar bersama sd 1%/hari
  const stocks = Array.from({ length: 60 }, (_, k) => {
    let p = 1000; const c = [p], vol = [1e6], t = [1_600_000_000];
    for (let i = 1; i < days; i++) { p *= 1 + g() * 0.012 + mkt[i]; c.push(p); vol.push(1e6); t.push(1_600_000_000 + i * 86400); }
    return { code: "S" + String(k).padStart(3, "0"), sector: "A", t, c, adj: c, vol };
  });
  const d = runEventStudy(buildPanel(stocks), { placebo: 2000 }).find((e) => e.id === "drop7");
  assert.ok(d.n >= 40, `n=${d.n}`);
  assert.ok(d.stats.every((s) => !s.significant), JSON.stringify(d.stats.map((s) => [s.h, s.pAdj])));
});
