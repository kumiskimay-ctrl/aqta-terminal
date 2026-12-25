import test from "node:test";
import assert from "node:assert/strict";
import { buildInsights } from "../src/lib/stocks/ownershipInsights.ts";
import { structureOf, investors } from "../src/lib/stocks/ownership.ts";

const h = (c, inv, pct, o = {}) => ({ c, iss: `PT ${c} Tbk`, inv, type: "CP", lf: "L", nat: "", dom: "", sl: 0, sc: 0, tot: pct * 1000, pct, ...o });
const rows = [h("AAAA", "X", 95), h("BBBB", "X", 60), h("BBBB", "Y", 20, { lf: "A" }), h("CCCC", "Z", 30), h("CCCC", "Y", 10, { lf: "A", sc: 1000 })];
const by = new Map(); for (const r of rows) (by.get(r.c) ?? by.set(r.c, []).get(r.c)).push(r);
const structs = [...by].map(([c, l]) => structureOf(c, l));

test("konsentrasi dan sisa publik", () => {
  const i = buildInsights(structs, investors({ date: "2026-11-30", rows }), null);
  assert.equal(i.issuers, 3);
  assert.deepEqual(i.concentration, { over50: 2, over75: 1, over90: 1 });
  assert.equal(i.thin[0].code, "AAAA"); // sisa 5% paling kecil
  assert.equal(i.foreign[0].code, "BBBB");
  assert.equal(i.widest[0].name, "X");
  assert.equal(i.moves, null);
  assert.ok(i.scrip.length === 1 && i.scrip[0].code === "CCCC");
});
test("perubahan bulanan dikelompokkan", () => {
  const c = (kind, dPct, code = "A") => ({ code, inv: "I", type: "CP", lf: "L", kind, dTot: dPct, dPct, prevPct: 1, curPct: 1 });
  const i = buildInsights(structs, [], [c("NAIK", 2), c("NAIK", 5), c("TURUN", -3), c("BARU", 1), c("KELUAR", -4)]);
  assert.equal(i.moves.up[0].dPct, 5);
  assert.equal(i.moves.down[0].dPct, -3);
  assert.equal(i.moves.exits[0].dPct, -4);
});
