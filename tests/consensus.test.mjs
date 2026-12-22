import test from "node:test";
import assert from "node:assert/strict";
import { buildConsensus } from "../src/lib/consensus.ts";

const tech = (decision, o = {}) => ({ decision, confidence: 70, validity: "Tinggi", warnings: [], levels: null, ...o });
const quant = (decision, o = {}) => ({ decision, evidenceLevel: "signifikan", confidence: 58, horizonDays: 5, warnings: [], whyWait: [], regime: "normal", levels: null, sizing: { riskPctEquity: 0.5, positionPctEquity: 20 }, ...o });

test("searah kuat -> arah diberikan, keyakinan = yang terendah", () => {
  const c = buildConsensus(tech("LONG"), quant("LONG"));
  assert.equal(c.final, "LONG"); assert.equal(c.status, "selaras"); assert.equal(c.grade, "kuat"); assert.equal(c.confidence, 58);
});
test("searah tetapi bukti indikatif -> sedang dan disarankan ukuran kecil", () => {
  const c = buildConsensus(tech("SHORT"), quant("SHORT", { evidenceLevel: "indikatif" }));
  assert.equal(c.final, "SHORT"); assert.equal(c.grade, "sedang"); assert.match(c.actions[0], /INDIKATIF/);
});
test("searah, quant signifikan, validitas teknikal rendah -> sedang", () => {
  assert.equal(buildConsensus(tech("LONG", { validity: "Rendah" }), quant("LONG")).grade, "sedang");
});
test("berlawanan -> WAIT, tidak pernah memilih pemenang", () => {
  const c = buildConsensus(tech("LONG"), quant("SHORT"));
  assert.equal(c.final, "WAIT"); assert.equal(c.status, "bertentangan"); assert.equal(c.lean, "WAIT");
  assert.match(c.conflict, /bertentangan|horizon/i); assert.match(c.conflict, /Quant lebih berbobot/);
  const w = buildConsensus(tech("SHORT"), quant("LONG", { evidenceLevel: "indikatif" }));
  assert.match(w.conflict, /tidak ada pihak/);
});
test("hanya satu mesin berarah -> WAIT dengan condongan", () => {
  const a = buildConsensus(tech("LONG"), quant("WAIT", { whyWait: ["edge tidak signifikan"] }));
  assert.equal(a.final, "WAIT"); assert.equal(a.status, "sebagian"); assert.equal(a.lean, "LONG"); assert.ok(a.reasons.some((r) => /edge tidak signifikan/.test(r)));
  const b = buildConsensus(tech("WAIT"), quant("SHORT"));
  assert.equal(b.final, "WAIT"); assert.equal(b.lean, "SHORT"); assert.match(b.headline, /quant condong SHORT/);
});
test("keduanya WAIT -> netral", () => {
  const c = buildConsensus(tech("WAIT"), quant("WAIT"));
  assert.equal(c.final, "WAIT"); assert.equal(c.status, "netral");
});
test("salah satu mesin tidak tersedia -> WAIT, tidak merekomendasikan dari satu sudut pandang", () => {
  const c = buildConsensus(tech("LONG"), null);
  assert.equal(c.final, "WAIT"); assert.equal(c.status, "data-sebagian"); assert.equal(c.lean, "LONG");
  assert.equal(buildConsensus(null, null).final, "WAIT");
});
test("peringatan kedua mesin digabung tanpa duplikat", () => {
  const c = buildConsensus(tech("LONG", { warnings: ["Funding tinggi", "x"] }), quant("LONG", { warnings: ["Funding tinggi", "y"] }));
  assert.deepEqual(c.caveats, ["Funding tinggi", "x", "y"]);
});
