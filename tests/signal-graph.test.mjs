import test from "node:test";
import assert from "node:assert/strict";
import { buildDossier, peerStats } from "../src/lib/stocks/signalGraph.ts";

function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
function series(n, seed, common) {
  const r = rng(seed); let p = 100; const t = [], adj = [];
  for (let i = 0; i < n; i++) { p *= 1 + gauss(r) * 0.01 + (common ? common[i] : 0); t.push(1e9 + i * 86400); adj.push(p); }
  return { t, adj };
}
test("peerStats: peer yang berbagi faktor pasar signifikan, peer independen tidak", () => {
  const r = rng(99); const common = Array.from({ length: 400 }, () => gauss(r) * 0.02);
  const target = series(400, 1, common);
  const peers = [{ code: "SAMA", ...series(400, 2, common) }, ...Array.from({ length: 30 }, (_, k) => ({ code: "IND" + k, ...series(400, 100 + k) }))];
  const out = peerStats(target, peers);
  assert.equal(out[0].code, "SAMA");
  assert.ok(out[0].sig && out[0].corr > 0.5);
  assert.equal(out.filter((p) => p.code.startsWith("IND") && p.sig).length, 0, "palsu positif");
});
const base = { code: "TEST", name: "Test", sector: "Finance", asOf: Date.UTC(2026, 11, 22), price: 1000, owners: null, group: null, flow: null, disclosures: [], quant: null, valuation: null, forensics: null, lab: null, peers: null };
test("dossier: setiap koneksi punya sumber, waktu, metode, kualitas", () => {
  const d = buildDossier({ ...base, owners: { date: "2026-12-18", holders: [{ i: "PT A", s: "A", pct: 20, delta: -1000 }] }, flow: { net5: -5000, net10: -9000, last: "2026-12-21" }, disclosures: [{ title: "Laporan", link: "https://x", at: Date.UTC(2026, 11, 20) }] });
  assert.ok(d.edges.length >= 3);
  for (const e of d.edges) { assert.ok(e.source && e.asOf && e.method && e.quality && e.kind); }
});
test("dossier: konvergensi dan kontradiksi dihitung dari sinyal, bukan dikarang", () => {
  const q = { sma50: 1100, sma200: 900, price: 1200, ret: { w1: 0.02, m1: 0.05, m3: 0.2 }, rsi14: 60, score: 72, support: 1000, resistance: 1300, volRatio: 1 };
  const pos = buildDossier({ ...base, quant: q, flow: { net5: 5000, net10: 9000, last: "x" }, valuation: { mid: 1500, upside: 0.25 } });
  assert.equal(pos.convergence.label, "searah positif");
  assert.equal(pos.contradictions.length, 0);
  const mix = buildDossier({ ...base, quant: q, flow: { net5: -5000, net10: -9000, last: "x" } });
  assert.ok(mix.contradictions.includes("Tren harga naik tetapi asing menjual"));
  assert.ok(mix.invalidation.some((x) => x.includes("SMA200")));
  const none = buildDossier(base);
  assert.equal(none.convergence.label, "data kurang");
});
