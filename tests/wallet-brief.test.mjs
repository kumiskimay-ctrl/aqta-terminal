import assert from "node:assert/strict";
import test from "node:test";
import { buildBrief, buildTrail } from "../src/lib/walletBrief.ts";

const node = (id, level, kind, label, o = {}) => ({ id, address: id === "r" ? "0xroot0000000000000000000000000000000000" : `0x${id}00000000000000000000000000000000000`.slice(0, 42), level, label, kind, contract: false, virtual: 0, inUsd: 0, outUsd: 0, flow: 0, txCount: 1, firstT: 1, lastT: 2, parents: 1, converge: false, ...o });
const edge = (source, target, hop, usd) => ({ id: `${source}>${target}`, source, target, hop, usd, count: 1, pct: 1, flowPct: 1, tokens: [], firstT: 1, lastT: 2, txs: [] });
const graph = (nodes, edges, over = {}) => ({ nodes, edges, destinations: [], patterns: [], risk: { level: "Low", reasons: [] }, summary: { loopCount: 0 }, ...over });
const an = (o) => ({ risk: "Low", totalIn: 0, totalOut: 0, net: 0, cexShare: 0, dexShare: 0, bridgeShare: 0, pattern: "x", truncated: false, ...o });

test("diam: tanpa graf", () => {
  const b = buildBrief({ active: false, balanceUsd: 5e6, analysis: an({}), graph: null });
  assert.equal(b.verdict, "Diam");
  assert.match(b.bullets[0], /\$5\.00M/);
});

test("dana keluar ke bursa: potensi jual dan jejak hulu ke hilir", () => {
  const nodes = [node("s1", 0, "cex", "Kraken", { outUsd: 3e6 }), node("r", 1, "wallet", null, { inUsd: 3e6, outUsd: 3e6 }), node("d1", 2, "cex", "Binance", { inUsd: 2.4e6 }), node("d2", 2, "wallet", null, { inUsd: 6e5 })];
  const edges = [edge("s1", "r", 0, 3e6), edge("r", "d1", 1, 2.4e6), edge("r", "d2", 1, 6e5)];
  const g = graph(nodes, edges, { destinations: [{ nodeId: "d1", address: null, label: "Binance", kind: "cex", usd: 2.4e6, flowUsd: 2.4e6, pct: 0.8, branches: 1, firstT: 1, lastT: 2 }] });
  const b = buildBrief({ active: true, balanceUsd: null, analysis: an({ totalIn: 3e6, totalOut: 3e6, cexShare: 0.8 }), graph: g });
  assert.equal(b.verdict, "Potensi jual");
  assert.equal(b.tone, "down");
  assert.ok(b.bullets.some((x) => /Hulu: 100%.*Kraken/.test(x)));
  const t = buildTrail(g);
  assert.deepEqual(t.map((s) => s.level), [0, 1, 2]);
  assert.equal(t[2].nodes[0].name, "Binance");
  assert.equal(t[2].nodes[0].terminal, true);
  assert.equal(t[2].nodes[0].from, "wallet dilacak");
  assert.ok(Math.abs(t[2].nodes[0].pct - 0.8) < 1e-9);
});

test("akumulasi saat net masuk besar", () => {
  const nodes = [node("s1", 0, "wallet", null, { outUsd: 9e6 }), node("r", 1, "wallet", null, { inUsd: 9e6, outUsd: 1e6 }), node("d1", 2, "dex", "Uniswap V3", { inUsd: 1e6 })];
  const b = buildBrief({ active: true, balanceUsd: null, analysis: an({ totalIn: 9e6, totalOut: 1e6, net: 8e6 }), graph: graph(nodes, [edge("s1", "r", 0, 9e6), edge("r", "d1", 1, 1e6)]) });
  assert.equal(b.verdict, "Akumulasi");
  assert.equal(b.tone, "up");
});

test("trail kosong bila tidak ada aliran", () => {
  assert.deepEqual(buildTrail(null), []);
  assert.deepEqual(buildTrail(graph([], [])), []);
});

test("hop dibatasi 4 node per kolom, sisanya dihitung", () => {
  const ds = Array.from({ length: 7 }, (_, i) => node(`d${i}`, 2, "wallet", null, { inUsd: 100 - i }));
  const g = graph([node("r", 1, "wallet", null, { inUsd: 10, outUsd: 10 }), ...ds], ds.map((d, i) => edge("r", d.id, 1, 100 - i)));
  const t = buildTrail(g);
  assert.equal(t.at(-1).nodes.length, 4);
  assert.equal(t.at(-1).more, 3);
});
