import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_CONFIG as C, initialState, step, signal, warmup } from "@/server/bot/engine";
import { replay } from "@/server/bot/report";
import { rng } from "@/server/quant/math";

const DAY = 86_400_000;
const series = (f, n = 200) => Array.from({ length: n }, (_, i) => { const c = f(i), o = i ? f(i - 1) : c; return { t: (i + 1) * DAY, o, h: Math.max(o, c) * 1.01, l: Math.min(o, c) * 0.99, c }; });
const up = series((i) => 100 * 1.005 ** i), down = series((i) => 100 * 0.995 ** i);
const at = (bars) => ({ BTC: bars.slice(-warmup(C) - 1) });
const T = up.at(-1).t;

test("sinyal: long saat naik, short saat turun, diam bila tidak sepakat", () => {
  assert.equal(signal(up.map((b) => b.c), C.lookbacks).dir, 1);
  assert.equal(signal(down.map((b) => b.c), C.lookbacks).dir, -1);
  const mix = up.map((b) => b.c); mix[mix.length - 1] = mix.at(-9) * 0.99;
  assert.equal(signal(mix, C.lookbacks).dir, 0);
});

test("ukuran: rugi di stop ≤ 1% modal, tanpa leverage", () => {
  for (const bars of [up, down]) {
    const { state, fills } = step(initialState(C), at(bars), C, T);
    assert.equal(fills.length, 1);
    const p = state.positions.BTC;
    assert.ok(Math.abs(p.qty) * Math.abs(p.entry - p.stop) <= C.startEquity * C.riskPerTrade + 1e-6);
    assert.ok(Math.abs(p.qty) * p.entry <= C.startEquity * C.maxPosition + 1e-6);
  }
});

test("bar yang sama tidak diproses dua kali", () => {
  const a = step(initialState(C), at(up), C, T);
  const b = step(a.state, at(up), C, T);
  assert.equal(b.fills.length, 0);
  assert.deepEqual(b.state, a.state);
});

test("stop kena saat harga melompat: diisi di harga buka yang lebih buruk", () => {
  const a = step(initialState(C), at(up), C, T);
  const o = a.state.positions.BTC.stop * 0.9;
  const bars = [...up, { t: T + DAY, o, h: o, l: o * 0.99, c: o }];
  const { fills, state } = step(a.state, at(bars), C, T + DAY);
  assert.equal(fills[0].reason, "stop loss");
  assert.ok(fills[0].price <= o);
  assert.equal(Object.keys(state.positions).length, 0, "tidak masuk lagi di bar yang sama");
});

test("rem: drawdown mematikan bot dan tetap mati", () => {
  const s = { ...initialState(C), cash: 8000, equity: 8000, peak: 10_000 };
  const a = step(s, at(up), C, T);
  assert.ok(a.state.killed);
  assert.equal(a.fills.length, 0);
  assert.equal(step(a.state, at([...up, { ...up.at(-1), t: T + DAY }]), C, T + DAY).fills.length, 0);
});

test("tombol darurat menutup semua dan tidak membuka", () => {
  const a = step(initialState(C), at(up), C, T);
  const b = step(a.state, at([...up, { ...up.at(-1), t: T + DAY, o: up.at(-1).c }]), C, T + DAY, true);
  assert.equal(Object.keys(b.state.positions).length, 0);
  assert.equal(b.fills.length, 1);
});

test("replay: pembukuan konsisten dan tidak mengintip masa depan", () => {
  const g = rng(5).gauss;
  let px = 100;
  const walk = Array.from({ length: 600 }, () => (px *= Math.exp(0.03 * g())));
  const data = series((i) => walk[i], 600);
  const a = replay({ BTC: data });
  assert.ok(a.trades > 0 && a.maxDd < 0.3 && Number.isFinite(a.ret));
  const run = (bars, n) => { let s = initialState(C); for (let i = warmup(C); i <= n; i++) s = step(s, { BTC: bars.slice(i - warmup(C), i) }, C, bars[i - 1].t).state; return s; };
  const changed = data.map((b, i) => (i < 400 ? b : { ...b, o: 1, h: 2, l: 0.5, c: 1 }));
  assert.deepEqual(run(data, 400), run(changed, 400));
});

test("closeAll: menutup posisi tanpa menunggu bar baru", async () => {
  const { closeAll } = await import("@/server/bot/engine");
  const a = step(initialState(C), at(up), C, T);
  const r = closeAll(a.state, C, T + 60_000, "tombol darurat");
  assert.equal(r.fills.length, 1);
  assert.equal(Object.keys(r.state.positions).length, 0);
  assert.equal(r.state.lastT, a.state.lastT);
});

test("laboratorium: lulus hanya bila semua syarat terpenuhi", async () => {
  const { judge, recentSharpe } = await import("@/server/bot/lab");
  const good = { spec: { name: "x" }, verdict: { level: "bukti-kuat" }, dsr: { dsr: 0.99 }, pbo: { pbo: 0.2 }, ablation: [{ name: "Biaya ×2", sharpe: 0.4 }], oosSeries: { r: Array.from({ length: 800 }, (_, i) => (i % 2 ? 0.01 : -0.005)) }, oos: {}, buyHold: {} };
  assert.equal(judge(good, "BTC").passed, true);
  for (const bad of [{ verdict: { level: "bukti-lemah" } }, { dsr: { dsr: null } }, { pbo: null }, { ablation: [] }, { oosSeries: { r: good.oosSeries.r.map((v) => -v) } }])
    assert.equal(judge({ ...good, ...bad }, "BTC").passed, false);
  assert.equal(recentSharpe([0.1, 0.2]), 0);
});
