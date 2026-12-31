import test from "node:test";
import assert from "node:assert/strict";
import { autoValuation, autoForensics } from "../src/lib/stocks/auto.ts";
import { pickFundamentals } from "../src/lib/stocks/fundamentals.ts";
import { badColumnFrom } from "../src/server/idxFundamentals.ts";
import { parseChart } from "../src/server/stockHistory.ts";
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);

test("pickFundamentals memilih alias pertama yang berisi, melaporkan yang hilang, cek mata uang", () => {
  const cols = ["total_revenue_ttm", "total_revenue", "net_income_ttm", "fundamental_currency_code"];
  const r = pickFundamentals(cols, [null, 500, 40, "IDR"], "fundamental_currency_code");
  assert.equal(r.values.revenue, 500);
  assert.equal(r.used.revenue, "total_revenue");
  assert.equal(r.values.netIncome, 40);
  assert.ok(r.missing.includes("fcf"));
  assert.ok(r.usable);
  const usd = pickFundamentals(cols, [1, 2, 3, "USD"], "fundamental_currency_code");
  assert.equal(usd.usable, false);
  const unk = pickFundamentals(["total_revenue"], [5], null);
  assert.ok(unk.usable && unk.warnings.length === 1);
});

test("badColumnFrom mengambil kolom terpanjang yang cocok", () => {
  const cols = ["total_assets_fq", "total_assets", "foo"];
  assert.equal(badColumnFrom('Unknown field "total_assets"', cols), "total_assets");
  assert.equal(badColumnFrom("bad column total_assets_fq here", cols), "total_assets_fq");
  assert.equal(badColumnFrom("tidak ada", cols), null);
});

test("parseChart melewati hari kosong", () => {
  const b = parseChart({ chart: { result: [{ timestamp: [1, 2, 3], indicators: { quote: [{ close: [10, null, 12], high: [11, null, 13], low: [9, null, 11], volume: [100, null, 300] }] } }] } });
  assert.deepEqual(b.close, [10, 12]);
  assert.throws(() => parseChart({}));
});

const fund = { fcf: 1000, debt: 500, cash: 300, shares: 100, eps: 10, bvps: 80, roe: 14, epsGrowth: 10, revGrowth: 6 };
const base = { price: 100, mcap: 10_000, pe: 10, pb: 1.25, sector: "Consumer", sectorPe: 12, sectorPb: 1.5, beta: 1, fund };

test("autoValuation: DCF, multiple, PBV wajar, ringkasan", () => {
  const v = autoValuation(base);
  near(v.inputs.netDebt, 200);
  near(v.inputs.growth, 0.08); // rata-rata 10% dan 6%
  near(v.inputs.coe, 0.125);
  assert.ok(v.dcf && v.dcf.perShare > 0);
  const per = v.methods.find((m) => m.name === "PER peer");
  near(per.fair, 120);
  near(per.upside, 0.2);
  const pbv = v.methods.find((m) => m.name === "PBV peer");
  near(pbv.fair, 120);
  const roe = v.methods.find((m) => m.name === "PBV wajar (ROE)");
  near(roe.fair, 80 * (0.14 - 0.04) / (0.125 - 0.04), 1e-6);
  assert.equal(v.summary.n, 4);
  assert.ok(v.summary.low <= v.summary.mid && v.summary.mid <= v.summary.high);
  assert.equal(v.scenarios.length, 3);
  assert.ok(v.scenarios[0].perShare < v.scenarios[2].perShare);
  assert.ok(v.inputs.wacc >= 0.09 && v.inputs.wacc <= 0.18);
});

test("autoValuation: pertumbuhan dibatasi, bank tanpa DCF, data kurang tetap jujur", () => {
  const hi = autoValuation({ ...base, fund: { ...fund, epsGrowth: 80, revGrowth: 60 } });
  near(hi.inputs.growth, 0.15);
  assert.ok(hi.notes.some((n) => /dibatasi/.test(n)));
  const bank = autoValuation({ ...base, sector: "Finance" });
  assert.equal(bank.dcf, null);
  assert.match(bank.methods[0].skipped, /bank/i);
  const none = autoValuation({ ...base, pe: null, pb: null, sectorPe: null, sectorPb: null, mcap: null, fund: {} });
  assert.equal(none.summary, null);
  assert.ok(none.methods.every((m) => m.fair == null && m.skipped));
  const noG = autoValuation({ ...base, fund: { fcf: 1000, debt: 0, cash: 0, shares: 100 } });
  assert.ok(noG.notes.some((n) => /asumsi sistem/.test(n)));
});

test("autoValuation: FCF negatif memakai 70% laba bersih dengan label", () => {
  const v = autoValuation({ ...base, fund: { ...fund, fcf: -50, netIncome: 800 } });
  near(v.inputs.fcf0, 560);
  assert.match(v.inputs.fcfSource, /70%/);
});

test("autoForensics: Altman Z'' dan cek rasio", () => {
  const f = { currentAssets: 500, currentLiabilities: 300, totalAssets: 1000, retainedEarnings: 200, ebit: 100, equity: 400, totalLiabilities: 600, cfo: 150, netIncome: 100, debtToEquity: 150, roe: 15, roa: 5 };
  const r = autoForensics(f, 1000, "Consumer");
  near(r.altman.z2, 3.336, 1e-9);
  assert.equal(r.altman.zone, "Aman");
  const cf = r.checks.find((c) => c.name.startsWith("Arus kas"));
  assert.equal(cf.value, "1.50×");
  assert.equal(cf.level, "ok");
  const de = r.checks.find((c) => c.name === "Utang ÷ ekuitas");
  assert.equal(de.value, "1.50×"); // 150 (%) dibaca sebagai 1,5×
  assert.equal(r.piotroski.score, 3);
  assert.equal(r.piotroski.of, 3);
});

test("autoForensics: data kosong tidak mengarang, bank tidak dapat Altman", () => {
  const r = autoForensics({}, null, "Finance");
  assert.equal(r.altman, null);
  assert.equal(r.piotroski, null);
  assert.ok(r.checks.every((c) => c.level === "na"));
  assert.ok(r.notes.length >= 2);
});

import { peerRanks } from "../src/lib/stocks/auto.ts";
test("peerRanks: PER termurah = persentil 100, negatif dikecualikan, sektor < 3 data = null", () => {
  const mk = (code, pe, m3, sector = "A") => ({ code, sector, pe, pb: 1, dy: 1, m3, y1: 0, mcap: 1, value: 1 });
  const rows = [mk("AAAA", 5, 10), mk("BBBB", 10, 20), mk("CCCC", 20, 30), mk("DDDD", -3, 40), mk("EEEE", 7, 5, "B")];
  const r = peerRanks("AAAA", rows);
  assert.equal(r.n, 4);
  assert.equal(r.ranks.find((x) => x.metric === "PER").pctile, 100);
  assert.equal(peerRanks("CCCC", rows).ranks.find((x) => x.metric === "PER").pctile, 0);
  assert.equal(peerRanks("DDDD", rows).ranks.find((x) => x.metric === "PER").pctile, null);
  assert.equal(r.ranks.find((x) => x.metric === "Return 3 bulan").pctile, 0);
  assert.equal(peerRanks("EEEE", rows).ranks[0].pctile, null);
  assert.equal(peerRanks("ZZZZ", rows).n, 0);
});

test("autoValuation: bank besar (BBCA) tidak diseret median PBV sektor kecil", () => {
  const bbca = { eps: 482.8, bvps: 2307, roe: 21.2, shares: 122.8e9, netIncome: 59.4e12, epsGrowth: 4, revGrowth: 2.5, debt: 6e12 };
  const v = autoValuation({ price: 5950, mcap: 736.6e12, pe: 12.3, pb: 2.58, sector: "Finance", sectorPe: 6.5, sectorPb: 1.25, peerN: 8, peerCodes: ["BBRI", "BMRI"], beta: 0.9, fund: bbca });
  assert.equal(v.isFinancial, true);
  assert.equal(v.methods.find((m) => m.name === "DCF").fair, null);
  const pbvw = v.methods.find((m) => m.name === "PBV wajar (ROE)");
  assert.ok(pbvw.fair > 4000 && pbvw.fair < 6500, `PBV wajar ${pbvw.fair}`);
  assert.equal(pbvw.weight, 2);
  assert.equal(v.methods.find((m) => m.name === "PBV peer").weight, 0.5);
  assert.ok(v.methods.find((m) => m.name === "PER peer").how.includes("emiten sepadan"));
  // nilai tengah berbobot jatuh pada salah satu metode dan berada di dalam kisaran
  assert.ok(v.summary.low <= v.summary.mid && v.summary.mid <= v.summary.high);
  assert.ok(v.summary.mid > 3000);
});
