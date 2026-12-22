import test from "node:test";
import assert from "node:assert/strict";
import { stockSignal } from "../src/lib/stocks/flowSignals.ts";

function px(kind) {
  const n = 120, c = [], vol = [], t = [];
  let p = 1000;
  for (let i = 0; i < n; i++) {
    const late = i >= n - 20;
    if (kind === "acc") { p *= late ? (i % 3 ? 1.0015 : 0.9985) : 0.997; vol.push(late ? (i % 3 ? 3e6 : 3.5e6) : 1e6); if (late && i % 4 === 0) vol[vol.length - 1] = 6e6; }
    else if (kind === "dist") { p *= late ? (i % 3 ? 0.997 : 1.002) : 1.004; vol.push(late ? (i % 3 ? 3e6 : 1e6) : 1e6); }
    else { p *= 1 + Math.sin(i * 1.3) * 0.004; vol.push(1e6); }
    c.push(p); t.push(i);
  }
  return { code: "XXXX", sector: "A", t, c, adj: c, vol };
}
test("pola akumulasi terdeteksi", () => { const s = stockSignal(px("acc"), [], 0.8); assert.equal(s.label, "Akumulasi"); assert.ok(s.reasons.length > 0); });
test("pola distribusi terdeteksi", () => { const s = stockSignal(px("dist"), [], 0.5); assert.equal(s.label, "Distribusi"); });
test("data datar netral, tanpa sinyal bandar/ritel", () => { const s = stockSignal(px("flat"), [], 0.5); assert.equal(s.label, "Netral"); assert.equal(s.bandar, false); assert.equal(s.retail, false); });
test("data kurang tidak menghasilkan sinyal", () => { const p = px("flat"); p.c = p.c.slice(0, 50); p.vol = p.vol.slice(0, 50); assert.equal(stockSignal(p, [], null), null); });
