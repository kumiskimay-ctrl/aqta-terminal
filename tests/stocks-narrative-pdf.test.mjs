import "./_register.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { extractText, getDocumentProxy } from "unpdf";
const { buildEvidence, digestPages, fullAnnual } = await import("../src/lib/stocks/narrativeAuto.ts");
const { pickDocs, accumulateHits } = await import("../src/server/narrativeDaily.ts");

test("PDF asli -> teks per halaman -> bukti dengan nomor halaman", async () => {
  const buf = new Uint8Array(readFileSync(new URL("./fixtures/laporan-tahunan-contoh.pdf", import.meta.url)));
  const { text } = await extractText(await getDocumentProxy(buf), { mergePages: false });
  assert.equal(text.length, 25);
  const d = digestPages({ url: "https://www.idx.co.id/x/lap.pdf", title: "Laporan Tahunan 2025", at: Date.now() }, text);
  assert.ok(fullAnnual([d]), "laporan 25 halaman dianggap terbaca penuh");
  const r = buildEvidence("energi", [d]);
  assert.equal(r.evidence.revenuePct, 12.5);
  assert.match(r.evidence.sources.revenue, /hlm 5/);
  assert.equal(r.evidence.contractRp, 1.2e12);
  assert.match(r.evidence.sources.contract, /hlm 8/);
  assert.equal(r.evidence.capacity, "beroperasi");
  assert.equal(r.evidence.operations, "komersial");
  assert.equal(r.evidence.capexPct, null, "tidak ada kalimat capex: tetap null, bukan nol");
  assert.ok(r.planCount >= 1, "kalimat target 2030 terhitung sebagai wacana, bukan realisasi");
  // tema lain tidak tersebut sama sekali di laporan penuh -> nol yang sah
  const ai = buildEvidence("ai", [d]);
  assert.equal(ai.evidence.revenuePct, 0);
  assert.equal(ai.status.revenue, "tidak ada");
});

test("pickDocs: terbaru per jenis, hanya PDF idx.co.id, buang iklan/undangan", () => {
  const mk = (title, at, link) => ({ title, at, link, source: "IDX", topics: [], tickers: [], kind: "idx", code: "BREN" });
  const got = pickDocs([
    mk("BREN: Laporan Tahunan 2023", 1, "https://www.idx.co.id/a/2023.pdf"),
    mk("BREN: Laporan Tahunan 2024", 2, "https://www.idx.co.id/a/2024.pdf"),
    mk("BREN: Bukti Iklan Laporan Tahunan 2025", 9, "https://www.idx.co.id/a/iklan.pdf"),
    mk("BREN: Paparan Publik 2025", 3, "https://www.idx.co.id/a/pp.pdf"),
    mk("BREN: Laporan Keuangan Q3 2025", 4, "https://evil.example.com/k.pdf"),
    mk("BREN: Laporan Keuangan Q2 2025", 5, "https://www.idx.co.id/a/lk.html"),
    mk("BREN: RUPS", 6, "https://www.idx.co.id/a/rups.pdf"),
  ]);
  assert.deepEqual(got.map((g) => g.link).sort(), ["https://www.idx.co.id/a/2024.pdf", "https://www.idx.co.id/a/pp.pdf"]);
});

test("accumulateHits: berita bertema per emiten, tanpa hitung ganda", async () => {
  const now = Date.now();
  const item = (title, link) => ({ title, link, source: "x", at: now, topics: [], tickers: ["BREN"] });
  const items = [item("BREN garap PLTS baru", "https://a/1"), item("BREN garap PLTS baru", "https://a/1"), item("BREN dan nikel", "https://a/2"), item("BREN naik", "https://a/3")];
  const map = await accumulateHits(items);
  assert.equal(Object.keys(map["BREN:energi"]).length, 1);
  assert.equal(Object.keys(map["BREN:nikel"]).length, 1);
  assert.equal(map["BREN:ai"], undefined);
});
