import { test } from "node:test";
import assert from "node:assert/strict";
import { avgValue, stockFast } from "../src/server/planContext.ts";

const row = (code, o = {}) => ({ code, name: code, sector: "Bank", pe: 10, pb: 1, dy: 2, rvol: 1, m1: 0, ch: 0, ...o });
const idx = [...Array.from({ length: 6 }, (_, i) => row("S" + i, { pe: 10, pb: 1 })), row("MURA", { pe: 5, pb: 0.5 }), row("MAHAL", { pe: 30, pb: 3 }), row("RUGI", { pe: -4 })];

test("avgValue: tanpa data volume bukan berarti tidak likuid", () => {
  assert.equal(avgValue([{ c: 100, v: 0 }, { c: 100, v: 0 }]), null);
  assert.equal(avgValue([{ c: 100, v: 10 }, { c: 200, v: 10 }]), 1500);
});

test("stockFast: likuiditas sangat tipis memicu veto, null tidak", () => {
  assert.equal(stockFast("MURA", idx, null, 1e8, false).vetoes.length, 1);
  assert.equal(stockFast("MURA", idx, null, null, false).vetoes.length, 0);
  assert.equal(stockFast("MURA", idx, null, 5e9, false).vetoes.length, 0);
});

test("stockFast: valuasi murah positif, mahal negatif, rugi negatif", () => {
  const v = (c) => stockFast(c, idx, null, 5e9, true).tilts.find((t) => t.key === "valuasi")?.score;
  assert.ok(v("MURA") > 0);
  assert.ok(v("MAHAL") < 0);
  assert.ok(v("RUGI") < 0);
  assert.equal(stockFast("MURA", idx, null, 5e9, false).tilts.find((t) => t.key === "valuasi"), undefined);
});

test("stockFast: free float tipis jadi peringatan", () => {
  const b = { pct20: 0.1, foreignLot20: 100, movers: [], hold: { floatPct: 12 }, daysToAbsorb: 3 };
  const c = stockFast("MURA", idx, b, 5e9, false);
  assert.ok(c.notes.some((n) => n.tone === "warn" && /tipis/.test(n.text)));
  assert.ok(c.tilts.some((t) => t.key === "arus" && t.score > 0));
});
