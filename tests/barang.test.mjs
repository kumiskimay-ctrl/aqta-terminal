import test from "node:test";
import assert from "node:assert/strict";
import { hitungBarang, holdings, gabung } from "../src/lib/stocks/barang.ts";

const px = (up) => { const n = 100, c = [], vol = [], t = []; let p = 1000; for (let i = 0; i < n; i++) { p += (i % 2 === 0) === up ? 5 : -2; c.push(p); vol.push(5_000_000 + (((i % 2 === 0) === up) ? 2_500_000 : 0)); t.push(1.7e9 + i * 86400); } return { code: "TEST", sector: "X", t, c, adj: c, vol }; };

test("penumpukan terdeteksi saat volume hari naik lebih besar", () => {
  const r = hitungBarang(px(true), []);
  assert.equal(r.label, "Menumpuk"); assert.ok(r.net20 > 0); assert.equal(r.series.length, 60); assert.equal(r.foreignLot20, null);
});
test("tanpa pemegang tidak ada angka float karangan", () => {
  const r = hitungBarang(px(true), []); const g = gabung([r], new Map(), new Map())[0];
  assert.equal(g.hold, null); assert.equal(g.floatShares, null); assert.equal(g.tone, "dim");
});
test("pembagian saham: sisa = 100 - pemegang besar", () => {
  const h = holdings([{ c: "TEST", i: "A", s: "L", sh: 600, pct: 60 }, { c: "TEST", i: "B", s: "A", sh: 100, pct: 10 }]).get("TEST");
  assert.equal(h.lockedPct, 70); assert.equal(h.floatPct, 30); assert.equal(h.foreignPct, 10); assert.equal(h.shares, 1000);
});
test("indikasi dan kekuatan terisi, asing berlawanan terdeteksi", () => {
  const f = Array.from({ length: 20 }, (_, i) => ({ date: `d${i}`, close: 1000, volume: 1e6, value: 1e9, freq: 100, fBuy: 0, fSell: 1e5 }));
  const r = hitungBarang(px(true), f);
  assert.ok(["Kuat", "Sedang", "Lemah"].includes(r.power)); assert.ok(r.indikasi.length > 10); assert.equal(r.foreignAgree, false);
});

import { moversOf } from "../src/lib/stocks/barang.ts";
test("moversOf: baru, naik, turun, keluar terdeteksi dan diurut menurut besar perubahan", () => {
  const m = moversOf([
    { c: "AAAA", i: "Baru", s: "L", sh: 100, pct: 6, psh: null, ppct: null },
    { c: "AAAA", i: "Naik", s: "A", sh: 200, pct: 12, psh: 100, ppct: 4 },
    { c: "AAAA", i: "Turun", s: "L", sh: 50, pct: 5.5, psh: 100, ppct: 9 },
    { c: "AAAA", i: "Keluar", s: "L", sh: 0, pct: null, psh: 80, ppct: 7 },
    { c: "AAAA", i: "Sama", s: "L", sh: 10, pct: 8, psh: 10, ppct: 8 },
  ]).get("AAAA");
  assert.deepEqual(m.map((x) => [x.i, x.kind]), [["Naik", "NAIK"], ["Keluar", "KELUAR"], ["Baru", "BARU"], ["Turun", "TURUN"]]);
});
