import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { allStructures, changes, ego, history, investors, normName, ownerGroups, parseOwnership, structureOf } from "../src/lib/stocks/ownership.ts";
import { readCsv } from "../src/lib/stocks/sheet.ts";

const HEAD = ["DATE", "SHARE_CODE", "ISSUER_NAME", "INVESTOR_NAME", "INVESTOR_TYPE", "LOCAL_FOREIGN", "NATIONALITY", "DOMICILE", "HOLDINGS_SCRIPLESS", "HOLDINGS_SCRIP", "TOTAL_HOLDING_SHARES", "PERCENTAGE"];
const row = (c, inv, pct, o = {}) => ["27-Feb-2026", c, `${c} Tbk`, inv, o.type ?? "CP", o.lf ?? "L", "", "INDONESIA", o.sl ?? pct * 1e6, o.sc ?? 0, o.tot ?? (o.sl ?? pct * 1e6) + (o.sc ?? 0), pct];
const snap = (rows, d = "27-Feb-2026") => parseOwnership([HEAD, ...rows.map((r) => (r[0] = d, r))], "x.csv");

test("angka Indonesia, tanggal, warkat dan jenis", () => {
  const s = parseOwnership([HEAD, ["27-Feb-2026", "AAAA", "A Tbk", "PT Induk", "CP", "L", "", "ID", "500.000.000", "100", "500.000.100", "41,5"]], "x.csv");
  assert.equal(s.date, "2026-02-27");
  assert.equal(s.rows[0].sl, 500000000);
  assert.equal(s.rows[0].sc, 100);
  assert.equal(s.rows[0].pct, 41.5);
});
test("kolom wajib hilang ditolak", () => {
  assert.throws(() => parseOwnership([["A", "B"], [1, 2]], "x.csv"), /SHARE_CODE/);
});
test("normalisasi nama", () => {
  assert.equal(normName("PT. Alamtri Resources Indonesia Tbk."), normName("ALAMTRI RESOURCES INDONESIA TBK PT"));
});
test("treasuri: nama pemegang sama dengan emiten; konsentrasi dan sisa", () => {
  const s = snap([row("AAAA", "PT Induk", 60), row("AAAA", "AAAA Tbk", 3), row("AAAA", "Pak Budi", 10, { type: "ID" })]);
  const st = structureOf("AAAA", s.rows);
  assert.equal(st.treasury?.pct, 3);
  assert.equal(st.disclosed, 73);
  assert.equal(st.rest, 27);
  assert.equal(st.top3, 73);
  assert.equal(st.hhi, 3600 + 9 + 100);
});
test("warkat dihitung proporsional", () => {
  const s = snap([row("AAAA", "X", 10, { sl: 900, sc: 100, tot: 1000 })]);
  assert.equal(structureOf("AAAA", s.rows).scripPct, 1);
});
test("persen pecahan Excel diubah ke persen", () => {
  const s = snap([row("AAAA", "X", 0.5), row("AAAA", "Y", 0.2)]);
  assert.equal(s.rows[0].pct, 50);
});
test("investor lintas emiten, grup, dan jaringan", () => {
  const s = snap([row("AAAA", "PT Induk", 60), row("BBBB", "PT INDUK TBK", 40), row("CCCC", "PT Lain", 30), row("CCCC", "PT Induk", 25), row("DDDD", "Solo", 99)]);
  const iv = investors(s).find((i) => i.key === normName("PT Induk"));
  assert.equal(iv.n, 3);
  const g = ownerGroups(s, 20);
  assert.equal(g.length, 1);
  assert.deepEqual(g[0].issuers, ["AAAA", "BBBB", "CCCC"]);
  const e = ego(s, { kind: "issuer", key: "AAAA" });
  assert.ok(e.nodes.some((n) => n.id === "I:CCCC"), "emiten tetangga lewat pemilik yang sama");
  assert.equal(e.nodes.filter((n) => n.id === e.nodes[0].id).length, 1);
});
test("perubahan posisi dan riwayat", () => {
  const a = snap([row("AAAA", "X", 10), row("AAAA", "Y", 5), row("AAAA", "Z", 2)], "27-Jan-2026");
  const b = snap([row("AAAA", "X", 12), row("AAAA", "W", 3), row("AAAA", "Z", 2)]);
  const c = changes(a, b);
  const k = Object.fromEntries(c.map((x) => [x.inv, x.kind]));
  assert.deepEqual(k, { X: "NAIK", W: "BARU", Y: "KELUAR" });
  const h = history([a, b], "AAAA");
  assert.deepEqual(h.series.find((s) => s.name === "Y").pct, [5, null]);
});
test("berkas KSEI nyata bila tersedia", { skip: !fs.existsSync("/home/claude/work/data/own/data/kepemilikan_saham_20260227.csv") }, () => {
  const s = parseOwnership(readCsv(fs.readFileSync("/home/claude/work/data/own/data/kepemilikan_saham_20260227.csv", "utf8")), "k.csv");
  assert.equal(s.date, "2026-02-27");
  assert.ok(s.rows.length > 7000);
  const st = allStructures(s);
  assert.ok(st.length > 900);
  assert.ok(st.every((x) => x.disclosed <= 100.0001));
  assert.ok(st.find((x) => x.code === "ADRO")?.treasury);
});
