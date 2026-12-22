import test from "node:test";
import assert from "node:assert/strict";
import { analyzeStatements } from "../src/lib/stocks/statements.ts";
const mk = (f) => Array.from({ length: 8 }, (_, i) => { const y = 2025 - Math.floor((7 - i) / 4) + 0, q = (i % 4); return null; });
const rows = (f) => { const out = []; for (let i = 7; i >= 0; i--) { const y = 2025 - Math.floor(i / 4), m = ["12-31", "09-30", "06-30", "03-31"][i % 4]; out.push({ date: `${y}-${m}`, v: f(7 - i) }); } return out; };
test("perusahaan sehat: tumbuh, kas nyata, utang ringan", () => {
  const s = analyzeStatements(rows((i) => ({ rev: 100 + i * 10, gp: 50, op: 30, ebitda: 35, ni: 20 + i, assets: 500, liab: 150, equity: 350, cash: 100, debt: 50, cfo: 25 + i, capex: -5, fcf: 20 + i })));
  assert.equal(s.stance, "Sehat"); assert.ok(s.score >= 70); assert.ok(s.strengths.length > s.risks.length);
});
test("laba besar tapi kas minim dan utang tinggi = Lemah/waspada", () => {
  const s = analyzeStatements(rows((i) => ({ rev: 100 - i * 5, gp: 30, op: 10, ebitda: 12, ni: 10, assets: 500, liab: 400, equity: 100, cash: 5, debt: 300, cfo: 1, capex: -20, fcf: -19 })));
  assert.notEqual(s.stance, "Sehat"); assert.ok(s.checks.find((c) => c.id === "cfo").level === "bad"); assert.ok(s.checks.find((c) => c.id === "der").level === "bad");
});
test("data tidak ada dilewati, bukan nol, dan cakupan turun", () => {
  const s = analyzeStatements(rows((i) => ({ rev: 100, ni: 10 })));
  assert.ok(s.checks.some((c) => c.level === "na")); assert.ok(s.coverage < 1);
});
test("kurang dari 2 kuartal tidak dianalisis", () => { assert.equal(analyzeStatements([{ date: "2025-12-31", v: {} }]), null); });
