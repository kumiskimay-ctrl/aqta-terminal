import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Pagar "rahasia dapur": teks yang tampil ke pelanggan tidak boleh menyebut asal data, penyedia, atau infrastruktur kita.
 * Dikecualikan: atribusi yang diwajibkan lisensi, tautan keluar, nama bursa yang memang menjadi isi pilihan pelanggan, dan alur unggah laporan.
 */
const FORBIDDEN = /idx\.co\.id|KSEI|Yahoo|Hyperliquid|Deribit|COIN-M|\bWatcher\b|laptop admin|Cloudflare|Gemini|Upstash|GitHub Actions|CoinGecko/;
const SKIP_FILES = [
  "TerminalShell.tsx", // atribusi CoinGecko wajib menurut ketentuan API
  "ContextPanel.tsx", // tautan keluar ke halaman publik
  // alur unggah laporan resmi (instruksi mengunduh dari bursa)
  "TvWidget.tsx", "LwChart.tsx",
];
const SKIP_DIRS = ["/api/", "/admin", "/privacy", "/terms", "/legal"];

const walk = (d, out = []) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith(".tsx")) out.push(p);
  }
  return out;
};
const files = [...walk("src/components"), ...walk("src/app/(terminal)")].filter((f) => !SKIP_DIRS.some((d) => f.includes(d)) && !SKIP_FILES.some((s) => f.endsWith(s)));

test("tampilan pelanggan tidak menyebut asal data atau infrastruktur", () => {
  const hits = [];
  for (const f of files) {
    readFileSync(f, "utf8").split("\n").forEach((line, i) => {
      const t = line.trim();
      if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*") || t.startsWith("import ")) return;
      const code = line.replace(/\/\*.*?\*\//g, "");
      const m = code.match(FORBIDDEN);
      if (m) hits.push(`${f}:${i + 1} (${m[0]})`);
    });
  }
  assert.deepEqual(hits, [], `menyebut rahasia dapur:\n${hits.join("\n")}`);
});

test("teks pustaka yang tampil ke pelanggan juga bersih", () => {
  for (const f of ["src/lib/stocks/connectDots.ts", "src/lib/stocks/signalGraph.ts", "src/lib/whaleAnalysis.ts"]) {
    const bad = readFileSync(f, "utf8").split("\n").filter((l) => !l.trim().startsWith("//") && !l.trim().startsWith("*") && !l.trim().startsWith("/*")).filter((l) => FORBIDDEN.test(l));
    assert.deepEqual(bad.map((l) => l.trim().slice(0, 90)), [], f);
  }
});

test("scanner tidak mengirim pesan galat per bursa", () => {
  const s = readFileSync("src/server/scanner.ts", "utf8");
  assert.doesNotMatch(s, /err: r\.status/);
  assert.doesNotMatch(s, /OKX\/Coinbase|feed whale terminal/);
});

test("publicSource menghapus nama penyedia dari label sumber", async () => {
  const { publicSource } = await import("@/lib/sourceLabel");
  const bad = /idx\.co\.id|KSEI|Yahoo|TradingView|CoinGecko|Binance|OKX|Bybit|Deribit|Hyperliquid/i;
  for (const s of ["Yahoo Finance fundamentals (tidak resmi)", "IDX resmi, dilengkapi Yahoo Finance (tidak resmi)", "KSEI via idx.co.id", "Screener TradingView, fundamental, asumsi sistem", "Binance Futures", "OKX", "CoinGecko", "Harga Yahoo / screener", "Yahoo Finance ^VIX"]) {
    const o = publicSource(s);
    assert.ok(o.length > 0 && !bad.test(o), `${s} -> ${o}`);
  }
});
