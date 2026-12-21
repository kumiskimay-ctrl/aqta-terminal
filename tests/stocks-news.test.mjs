import assert from "node:assert/strict";
import { parseFeed } from "../src/lib/stocks/newsParse.ts";
const xml = `<?xml version="1.0"?><rss><channel>
<item><title><![CDATA[BBCA (BBCA) bagi dividen, laba bersih naik]]></title><link>https://x.test/a</link><pubDate>Mon, 21 Dec 2026 09:00:00 +0700</pubDate></item>
<item><title>Rupiah menguat, BI Rate tetap &amp; inflasi turun</title><link>https://x.test/b</link><pubDate>Mon, 21 Dec 2026 08:00:00 +0700</pubDate></item>
<item><title>Tanpa tanggal</title><link>https://x.test/c</link></item>
<item><title>Link berbahaya</title><link>javascript:alert(1)</link><pubDate>Mon, 21 Dec 2026 08:00:00 +0700</pubDate></item>
<item><title>GOTO.JK dan ABCD (ABCD) tidak dikenal</title><link>https://x.test/d</link><pubDate>Mon, 21 Dec 2026 07:00:00 +0700</pubDate></item>
</channel></rss>`;
const known = new Set(["BBCA", "GOTO"]);
const r = parseFeed(xml, "Uji", known);
assert.equal(r.length, 3, "item tanpa tanggal dan link non-http dibuang");
assert.deepEqual(r[0].tickers, ["BBCA"]); assert.deepEqual(r[0].topics, ["Dividen", "Laporan keuangan"]);
assert.ok(r[1].topics.includes("Makro") && r[1].title.includes("& inflasi"));
assert.deepEqual(r[2].tickers, ["GOTO"], "ABCD tidak ada di daftar emiten => diabaikan");
console.log("ok berita: parser 4 aturan");
