// Kirim laporan KSEI "Pemegang Efek di atas 1%" (CSV) ke server agar tab Struktur pemilik terisi untuk semua pengguna.
// Pakai:  node kirim-kepemilikan.mjs <berkas.csv> [https://aquant-labs.vercel.app]
// Butuh variabel lingkungan INGEST_TOKEN (sama dengan yang dipakai kolektor). Untuk XLSX, simpan dulu sebagai CSV.
import { readFileSync } from "node:fs";
import { basename } from "node:path";

const [file, base = process.env.APP_URL ?? "https://aquant-labs.vercel.app"] = process.argv.slice(2);
if (!file || !process.env.INGEST_TOKEN) { console.error("Pakai: INGEST_TOKEN=... node kirim-kepemilikan.mjs berkas.csv [url]"); process.exit(1); }
const csv = readFileSync(file, "utf8");
const res = await fetch(`${base.replace(/\/$/, "")}/api/cron/ingest-idx`, { method: "POST", headers: { authorization: `Bearer ${process.env.INGEST_TOKEN}`, "content-type": "application/json" }, body: JSON.stringify({ ownership: { csv, name: basename(file) } }) });
console.log(res.status, await res.text());
process.exit(res.ok ? 0 : 1);
