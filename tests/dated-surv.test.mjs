import assert from "node:assert/strict";
import test from "node:test";
import { datedRow, parseBinanceDelivery, parseDeribit } from "../src/lib/dated.ts";
import { diffUniverse } from "../src/server/quant/survivorship.ts";

test("parser nama kontrak Binance dan Deribit", () => {
  assert.equal(parseBinanceDelivery("BTCUSD_260327").coin, "BTC");
  assert.equal(new Date(parseBinanceDelivery("ETHUSD_260626").expiry).toISOString(), "2026-06-26T08:00:00.000Z");
  assert.equal(parseBinanceDelivery("BTCUSD_PERP"), null);
  assert.equal(new Date(parseDeribit("BTC-27MAR26").expiry).toISOString(), "2026-03-27T08:00:00.000Z");
  assert.equal(parseDeribit("BTC-PERPETUAL"), null);
  assert.equal(parseDeribit("ETH-5JUN26").coin, "ETH");
});

test("basis tahunan dihitung dari mark, indeks, dan sisa hari", () => {
  const now = Date.UTC(2026, 0, 1);
  const expiry = now + 73 * 86_400_000; // 73 hari = 1/5 tahun
  const r = datedRow({ coin: "BTC", contract: "X", expiry, mark: 101, index: 100, source: "Deribit" }, now);
  assert.ok(Math.abs(r.basisPct - 1) < 1e-9);
  assert.ok(Math.abs(r.annualizedPct - 5) < 1e-9);
  assert.equal(datedRow({ coin: "BTC", contract: "X", expiry: now - 1, mark: 1, index: 1, source: "Deribit" }, now), null);
  assert.equal(datedRow({ coin: "BTC", contract: "X", expiry, mark: 0, index: 1, source: "Deribit" }, now), null);
});

test("selisih universe: pair yang hilang dilaporkan dengan tanggal terakhir terlihat", () => {
  const h = [{ day: "2026-12-20", symbols: ["BTCUSDT", "LUNAUSDT", "ETHUSDT"] }, { day: "2026-12-21", symbols: ["BTCUSDT", "ETHUSDT"] }];
  const d = diffUniverse(h, ["BTCUSDT", "ETHUSDT"]);
  assert.deepEqual(d, [{ symbol: "LUNAUSDT", lastSeen: "2026-12-20" }]);
});
