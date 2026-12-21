import assert from "node:assert/strict";
import { sectorStats, opportunities, volumeSignals, median } from "../src/lib/stocks/market.ts";
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok", name); };
const row = (o) => ({ code: "X", name: "X", price: 1000, ch: 0, volume: 1, value: 1e10, mcap: 1e13, sector: "A", pe: 10, pb: 1.5, dy: 0, w1: 0, m1: 0, m3: 0, ytd: 0, y1: 0, rsi: 50, rating: 0, rvol: 1, logo: null, ...o });
t("median", () => { assert.equal(median([3, 1, 2]), 2); assert.equal(median([1, 2, 3, 4]), 2.5); assert.equal(median([]), null); });
t("sektor: agregat benar", () => {
  const rows = [row({ code: "A1", sector: "A", mcap: 3e12, ch: 2, m1: 10, m3: 20, pe: 10 }), row({ code: "A2", sector: "A", mcap: 1e12, ch: -2, m1: 6, m3: 10, pe: 20 }), row({ code: "A3", sector: "A", mcap: 1e12, ch: 4, m1: 8, m3: 15, pe: -5 }),
    row({ code: "B1", sector: "B", ch: 1, m1: -5, m3: -10 }), row({ code: "B2", sector: "B", ch: -1, m1: -3, m3: -8 }), row({ code: "B3", sector: "B", ch: 0, m1: -4, m3: -9 })];
  const s = Object.fromEntries(sectorStats(rows).map((x) => [x.sector, x]));
  assert.equal(s.A.count, 3);
  assert.ok(Math.abs(s.A.chW - (2 * 3 - 2 * 1 + 4 * 1) / 5) < 1e-9);   // berbobot mcap = 1.6
  assert.equal(s.A.m1, 8); assert.equal(s.A.m3, 15);
  assert.ok(Math.abs(s.A.breadth - 200 / 3) < 1e-9);
  assert.equal(s.A.pe, 15);   // PE negatif dibuang: median(10,20)
  assert.equal(s.A.phase, "Memimpin"); assert.equal(s.B.phase, "Tertinggal");
  assert.ok(s.A.rs > s.B.rs);
});
t("sektor: terlalu sedikit emiten => Data kurang", () => { const s = sectorStats([row({ sector: "Z", m1: 5, m3: 5 }), row({ sector: "A", m1: 1, m3: 1 }), row({ sector: "A", m1: 1, m3: 1 }), row({ sector: "A", m1: 1, m3: 1 })]); assert.equal(s.find((x) => x.sector === "Z").phase, "Data kurang"); });
t("opportunity: filter likuiditas dan alasan", () => {
  const rows = [row({ code: "VAL", pe: 5, pb: 0.7, m1: 5, m3: 10, dy: 6, rsi: 45 }), row({ code: "PE1", pe: 12 }), row({ code: "PE2", pe: 14 }), row({ code: "ILQ", value: 1e8, pe: 3, pb: 0.3 }), row({ code: "LOSS", pe: null, pb: null, m1: 1, m3: 1 })];
  const o = opportunities(rows);
  assert.equal(o[0].code, "VAL"); assert.ok(o[0].tags.includes("Value") && o[0].tags.includes("Dividen") && o[0].tags.includes("Momentum"));
  assert.ok(!o.some((x) => x.code === "ILQ"));
  assert.ok(o.every((x) => x.score >= 0 && x.score <= 100));
});
t("opportunity: risiko overbought dicatat", () => { const o = opportunities([row({ code: "HOT", pe: 5, pb: 0.5, m1: 30, m3: 120, rsi: 85, ch: 20 }), row({ code: "B", pe: 12 }), row({ code: "C", pe: 14 })]); const h = o.find((x) => x.code === "HOT"); assert.ok(h.risks.length >= 3); });
t("volume: sinyal dan label", () => { const v = volumeSignals([row({ code: "UP", rvol: 4, ch: 5 }), row({ code: "DN", rvol: 3, ch: -4 }), row({ code: "LOW", rvol: 1.2, ch: 5 }), row({ code: "ILQ", rvol: 9, ch: 1, value: 1e6 })]); assert.deepEqual(v.map((x) => x.code), ["UP", "DN"]); assert.equal(v[1].label, "Volume tinggi + turun"); });
console.log(`\n${n} tes lolos`);
