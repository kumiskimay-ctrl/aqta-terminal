import test from "node:test";
import assert from "node:assert/strict";
import { connectedStudy, causalZ, forwardSum, pctRank, benjaminiHochberg, wilson } from "../src/server/quant/connect.ts";
import { rng } from "../src/server/quant/math.ts";

function world(seed, T, beta, lagTrue = 1) {
  const R = rng(seed);
  const mkx = () => { const x = []; let p = 0; for (let i = 0; i < T; i++) { p = 0.4 * p + R.gauss(); x.push(p); } return x; };
  const planted = mkx();
  const noise = [mkx(), mkx(), mkx(), mkx(), mkx()];
  const y = Array.from({ length: T }, (_, t) => (t >= lagTrue ? beta * planted[t - lagTrue] / 1.1 : 0) * 0.01 + 0.01 * R.gauss());
  const layers = [planted, ...noise].map((x, i) => ({ id: `L${i}`, label: i === 0 ? "ditanam" : `noise${i}`, layer: "uji", x, source: "sintetis" }));
  return { t: Array.from({ length: T }, (_, i) => 1.6e12 + i * 86400000), targets: [{ id: "px", label: "harga", y }], layers };
}

test("hubungan yang ditanam terdeteksi dan terkonfirmasi di data konfirmasi", () => {
  const w = world(1, 1800, 0.35);
  const s = connectedStudy(w.t, w.targets, w.layers, { perms: 299 });
  const hit = s.links.filter((l) => l.status === "terkonfirmasi");
  assert.ok(hit.length >= 1, "harus ada yang terkonfirmasi");
  assert.ok(hit.every((l) => l.layer === "L0"), "hanya lapisan ditanam yang boleh terkonfirmasi");
  const best = hit.find((l) => l.lag === 1);
  assert.ok(best && best.hold && best.hold.ic > 0);
});
test("tanpa hubungan sama sekali: tidak ada yang terkonfirmasi (3 benih berbeda)", () => {
  for (const seed of [21, 22, 23]) {
    const w = world(seed, 1500, 0);
    const s = connectedStudy(w.t, w.targets, w.layers, { perms: 299 });
    assert.equal(s.links.filter((l) => l.status === "terkonfirmasi").length, 0, `benih ${seed}`);
  }
});
test("tidak ada kebocoran: prediktor dari masa depan tidak terkonfirmasi (lag ≥ 1 menutupnya)", () => {
  // y[t] ditentukan oleh x[t+1] (masa depan). Dengan lag ≥ 1 prediktor di t tidak boleh 'melihat' itu.
  const R = rng(31); const T = 1500; const x = []; for (let i = 0; i < T; i++) x.push(R.gauss());
  const y = x.map((_, t) => 0.01 * (x[t + 1] ?? 0) * 0.4 + 0.01 * R.gauss());
  const s = connectedStudy(Array.from({ length: T }, (_, i) => i * 86400000), [{ id: "px", label: "h", y }], [{ id: "F", label: "masa depan", layer: "uji", x, source: "s" }], { perms: 299 });
  // x[t+1] menentukan y[t]; prediktor x[t] untuk y[t+lag] tidak punya hubungan
  assert.equal(s.links.filter((l) => l.status === "terkonfirmasi").length, 0);
});
test("causalZ hanya memakai data sampai t", () => {
  const x = Array.from({ length: 300 }, (_, i) => Math.sin(i / 5));
  const z1 = causalZ(x, 60);
  const x2 = [...x]; x2[250] = 99;
  const z2 = causalZ(x2, 60);
  for (let i = 0; i < 250; i++) assert.equal(z1[i], z2[i]);
});
test("forwardSum, pctRank, BH, Wilson", () => {
  assert.deepEqual(forwardSum([1, 2, 3, 4, 5], 1, 2).slice(0, 3), [5, 7, 9]);
  assert.ok(Number.isNaN(forwardSum([1, 2, 3], 1, 2)[1]));
  assert.deepEqual(pctRank([10, 30, 20, 20]).map((v) => +v.toFixed(2)), [0.2, 0.8, 0.5, 0.5]);
  assert.deepEqual([...benjaminiHochberg([0.001, 0.5, 0.012, 0.9], 0.1)].sort(), [0, 2]);
  const [lo, hi] = wilson(8, 10); assert.ok(lo > 0.4 && hi < 0.98);
});
test("data terlalu pendek memberi status data-kurang, bukan hasil", () => {
  const w = world(41, 400, 0.4);
  const s = connectedStudy(w.t, w.targets, w.layers, { perms: 99 });
  assert.ok(s.links.every((l) => l.status !== "terkonfirmasi"));
  assert.ok(s.notes.some((n) => n.includes("Histori hanya")));
});
