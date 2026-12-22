#!/usr/bin/env node
// Kolektor data bursa: jalankan di komputer sendiri (koneksi rumah) setelah bursa tutup.
// Mengambil total transaksi per broker dan arus asing per saham dari idx.co.id,
// lalu mengirimnya ke AQUANT. Pengguna aplikasi tidak perlu melakukan apa pun.
//
// Pakai:  APP_URL=https://aquant-labs.vercel.app CRON_SECRET=... node scripts/collector/idx-collector.mjs [YYYY-MM-DD]
// Perlu Node 18+. Tidak ada paket tambahan.

const APP = (process.env.APP_URL || "").replace(/\/$/, "");
const SECRET = process.env.CRON_SECRET || "";
if (!APP || !SECRET) { console.error("Set APP_URL dan CRON_SECRET."); process.exit(2); }

const BASE = process.env.IDX_BASE || "https://www.idx.co.id";
const HEAD = { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36", accept: "application/json, text/plain, */*", "accept-language": "id,en;q=0.8", referer: `${BASE}/id/data-pasar/ringkasan-perdagangan/ringkasan-saham/` };

const wib = new Date(Date.now() + 7 * 3600e3);
let date = process.argv[2];
if (!date) { // hari kerja terakhir (Sabtu/Minggu mundur ke Jumat)
  const d = new Date(wib); const dow = d.getUTCDay();
  if (dow === 6) d.setUTCDate(d.getUTCDate() - 1); else if (dow === 0) d.setUTCDate(d.getUTCDate() - 2);
  date = d.toISOString().slice(0, 10);
}
const compact = date.replaceAll("-", "");

async function get(path) {
  const res = await fetch(`${BASE}${path}`, { headers: HEAD, signal: AbortSignal.timeout(30000) });
  const text = await res.text();
  if (!res.ok || /Just a moment|Performing security verification/i.test(text)) {
    throw new Error(`idx.co.id menolak permintaan (HTTP ${res.status}). Kemungkinan tantangan Cloudflare. Coba dari koneksi rumah biasa, atau tunggu beberapa menit. Skrip ini tidak mencoba melewati verifikasi bot.`);
  }
  try { return JSON.parse(text); } catch { throw new Error("Jawaban idx.co.id bukan JSON."); }
}
const pick = (o, ...keys) => { for (const k of keys) if (o[k] != null) return o[k]; return undefined; };
const rows = (j) => (Array.isArray(j) ? j : j?.data ?? j?.Data ?? j?.results ?? []);

const out = { date, brokers: [], foreign: [] };
const errors = [];

try {
  const j = await get(`/primary/TradingSummary/GetBrokerSummary?length=1000&start=0&date=${compact}`);
  for (const r of rows(j)) {
    const id = String(pick(r, "IDFirm", "FirmId", "BrokerCode", "Code") ?? "").toUpperCase();
    out.brokers.push({ id, name: String(pick(r, "FirmName", "Name", "BrokerName") ?? id), value: Number(pick(r, "Value", "TotalValue") ?? NaN), volume: Number(pick(r, "Volume", "TotalVolume") ?? NaN), freq: Number(pick(r, "Frequency", "Freq") ?? 0) });
  }
} catch (e) { errors.push(`broker: ${e.message}`); }

try {
  const j = await get(`/primary/TradingSummary/GetStockSummary?length=1000&start=0&date=${compact}`);
  for (const r of rows(j)) {
    out.foreign.push({ code: String(pick(r, "StockCode", "Code") ?? "").toUpperCase(), buy: Number(pick(r, "ForeignBuy") ?? NaN), sell: Number(pick(r, "ForeignSell") ?? NaN), value: Number(pick(r, "Value") ?? 0), volume: Number(pick(r, "Volume") ?? NaN), close: pick(r, "Close", "ClosePrice") ?? null });
  }
} catch (e) { errors.push(`asing: ${e.message}`); }

console.log(`Tanggal ${date}: ${out.brokers.length} broker, ${out.foreign.length} saham.`);
for (const e of errors) console.error("Gagal:", e);
if (!out.brokers.length && !out.foreign.length) process.exit(1);

const res = await fetch(`${APP}/api/cron/ingest-idx`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${SECRET}` }, body: JSON.stringify(out) });
console.log("Server:", res.status, await res.text());
process.exit(res.ok ? 0 : 1);
