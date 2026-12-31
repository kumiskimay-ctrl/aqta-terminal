import { plainMeaning } from "../src/lib/consensus.ts";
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

const ctxBase = { coin: "SOL", fundingPct: 0.01, regimeCrypto: { label: "Risk-on", score: 0.5 }, regimeGlobal: { label: "Risk-on", score: 0.4 }, fng: { value: 55, label: "Neutral" }, coinCh7d: 8, coinCh30d: 25, btcCh30d: 10, breadth7d: 0.7 };
test("konteks: SHORT searah indikator tetapi pasar risk-on luas -> konteks menentang, tingkat turun, arah tidak dibalik", () => {
  const base = buildConsensus(tech("SHORT"), quant("SHORT"));
  const c = buildConsensus(tech("SHORT"), quant("SHORT"), ctxBase);
  assert.equal(c.final, "SHORT");
  assert.equal(base.grade, "kuat");
  assert.equal(c.grade, "sedang");
  assert.equal(c.context.stance, "menentang");
  assert.ok(c.context.factors.every((f) => f.source && f.text));
  assert.match(c.actions[0], /Konteks pasar menentang/);
  assert.ok(c.context.alternative && c.context.invalidation.length);
});
test("konteks: LONG dengan pasar risk-on tidak menurunkan tingkat; funding padat menentang", () => {
  const ok = buildConsensus(tech("LONG"), quant("LONG"), ctxBase);
  assert.equal(ok.grade, "kuat"); assert.equal(ok.context.stance, "mendukung");
  const crowded = buildConsensus(tech("LONG"), quant("LONG"), { ...ctxBase, fundingPct: 0.09, regimeCrypto: { label: "Risk-off", score: -0.5 }, breadth7d: 0.3 });
  assert.equal(crowded.context.stance, "menentang"); assert.equal(crowded.grade, "sedang");
  assert.ok(crowded.context.factors.some((f) => /squeeze/.test(f.text)));
});
test("konteks: WAIT tanpa condongan tidak dinilai; data kurang tidak mengubah tingkat", () => {
  assert.equal(buildConsensus(tech("WAIT"), quant("WAIT"), ctxBase).context, null);
  const few = buildConsensus(tech("LONG"), quant("LONG"), { ...ctxBase, regimeCrypto: null, regimeGlobal: null, fundingPct: null, breadth7d: null, coinCh30d: null, fng: null });
  assert.equal(few.context.stance, "data kurang"); assert.equal(few.grade, "kuat");
  assert.equal(buildConsensus(tech("LONG"), quant("LONG")).context, null);
});

test("konteks: whale searah mendukung, berlawanan menentang, bukti <2 diabaikan", () => {
  const w = (lean) => ({ lean, score: lean === "LONG" ? 0.5 : -0.5, evidence: 3, confidence: "sedang", summary: "x" });
  const sup = buildConsensus(tech("LONG"), quant("LONG"), { ...ctxBase, whale: w("LONG") });
  assert.ok(sup.context.factors.find((f) => f.name === "Perilaku whale").stance === "mendukung");
  const opp = buildConsensus(tech("LONG"), quant("LONG"), { ...ctxBase, whale: w("SHORT") });
  assert.equal(opp.context.factors.find((f) => f.name === "Perilaku whale").stance, "menentang");
  const weak = buildConsensus(tech("LONG"), quant("LONG"), { ...ctxBase, whale: { ...w("SHORT"), evidence: 1 } });
  assert.ok(!weak.context.factors.some((f) => f.name === "Perilaku whale"));
});

test("plainMeaning: kalimat awam sesuai verdict", async () => {
  const { buildConsensus } = await import("../src/lib/consensus.ts");
  const w = buildConsensus(null, null);
  assert.match(plainMeaning(w), /menunggu|Menunggu|Belum/);
  assert.ok(plainMeaning(w).length > 20);
});
