import test from "node:test";
import assert from "node:assert/strict";
import { loadOwnership, saveOwnership, snapshotFromCsv } from "../src/server/ownershipStore.ts";

const csv = (d, pct) => `date,share_code,issuer_name,investor_name,investor_type,local_foreign,nationality,domicile,holdings_scripless,holdings_scrip,total_holding_shares,percentage\n${d},AAAA,A Tbk,"PT Induk, Tbk",CP,L,,INDONESIA,"1.000",5,"1.005",${pct}\n`;

test("simpan dan muat laporan terkompresi, urut tanggal", async () => {
  await saveOwnership(snapshotFromCsv(csv("27-Feb-2026", 40), "a.csv"));
  await saveOwnership(snapshotFromCsv(csv("30-Jan-2026", 35), "b.csv"));
  const s = await loadOwnership();
  assert.deepEqual(s.map((x) => x.date), ["2026-01-30", "2026-02-27"]);
  assert.equal(s[1].rows[0].inv, "PT Induk, Tbk");
  assert.equal(s[1].rows[0].sc, 5);
});
