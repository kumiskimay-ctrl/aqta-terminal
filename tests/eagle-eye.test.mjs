import test from "node:test";
import assert from "node:assert/strict";
import { eagleRow, eagleEye } from "../src/lib/stocks/eagleEye.ts";
const base = { code: "AAAA", name: "A", sector: "S", value: 5e9, verdict: null, composite: null, insider: null, pattern: null, foreignPct: null, sectorQuad: null, setups: [] };
test("empat sumber sejalan = Konfluensi positif", () => {
  const r = eagleRow({ ...base, verdict: { stance: "Condong positif", score: 70, coverage: 0.8 }, insider: { net: 5, cluster: true }, pattern: "Akumulasi", foreignPct: 0.05, sectorQuad: "Leading" });
  assert.equal(r.label, "Konfluensi positif"); assert.ok(r.score > 0.9 && r.pos === 5);
});
test("sinyal berat bertentangan = Campuran, bukan dipaksa searah", () => {
  const r = eagleRow({ ...base, verdict: { stance: "Condong positif", score: 70, coverage: 0.8 }, insider: { net: -5, cluster: false }, pattern: "Akumulasi", foreignPct: -0.05, sectorQuad: "Lagging" });
  assert.equal(r.label, "Campuran");
});
test("kurang dari tiga sumber = belum cukup sinyal", () => { assert.equal(eagleRow({ ...base, pattern: "Akumulasi", foreignPct: 0.05 }).label, "Belum cukup sinyal"); });
test("Quant belum terbukti berbobot kecil, setup terbukti berbobot besar", () => {
  const a = eagleRow({ ...base, composite: { rank: 1, verdict: "tidak ada keunggulan" } }).signals[0].w, b = eagleRow({ ...base, composite: { rank: 1, verdict: "indikasi kuat" } }).signals[0].w;
  assert.ok(b > a * 2); assert.equal(eagleRow({ ...base, setups: [{ name: "x", verdict: "tidak ada edge" }] }).signals.length, 0); assert.equal(eagleRow({ ...base, setups: [{ name: "x", verdict: "edge terbukti" }] }).signals[0].w, 2);
});
test("saham tidak likuid dibuang dan meter edge jujur bila belum ada bukti", () => {
  const o = eagleEye([{ ...base, value: 1e8 }], { compositeVerdict: "tidak ada keunggulan", setupVerdicts: [{ name: "x", verdict: "tidak ada edge" }], sectors: [], insiderHeadline: null });
  assert.equal(o.rows.length, 0); assert.match(o.headline, /Belum ada alat/); assert.equal(o.summary.proven, 0);
});
