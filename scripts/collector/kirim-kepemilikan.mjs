// Kirim laporan KSEI "Data Kepemilikan Saham di atas 1%" (PDF dari IDX) ke aplikasi, sekali jalan atau terus memantau folder.
//
//   Sekali:   INGEST_TOKEN=... node scripts/collector/kirim-kepemilikan.mjs "C:\Users\Anda\Downloads\Data Kepemilikan Saham ....pdf"
//   Pantau:   INGEST_TOKEN=... node scripts/collector/kirim-kepemilikan.mjs --watch "C:\Users\Anda\Downloads"
//   Dari URL: INGEST_TOKEN=... node scripts/collector/kirim-kepemilikan.mjs --url https://.../berkas.pdf
//
// Opsi: --app https://aquant-labs.vercel.app (atau APP_URL). Berkas CSV juga diterima. Butuh `npm install` (memakai unpdf) dan Node 20+.
// --watch mengirim PDF baru yang namanya memuat "kepemilikan" atau "ownership"; berkas yang sudah terkirim dicatat di ~/.aquant-kepemilikan.json.
// Skrip tidak melewati verifikasi bot: bila idx.co.id menantang unduhan, simpan PDF dari browser Anda lalu kirim/pantau.
import { gzipSync } from "node:zlib";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const app = (opt("--app") ?? process.env.APP_URL ?? "https://aquant-labs.vercel.app").replace(/\/$/, "");
const token = process.env.INGEST_TOKEN;
if (!token) { console.error("Isi INGEST_TOKEN (sama dengan yang dipakai kolektor IDX)."); process.exit(1); }
const STATE = join(homedir(), ".aquant-kepemilikan.json");
const seen = existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")) : {};

async function pdfPages(buf) {
  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const tc = await (await pdf.getPage(n)).getTextContent();
    pages.push(tc.items.filter((i) => typeof i.str === "string" && i.str.trim() && i.transform).map((i) => [i.str, Math.round(i.transform[4] * 10) / 10, Math.round(i.transform[5] * 10) / 10]));
  }
  return pages;
}

async function send(name, buf) {
  const isPdf = buf.subarray(0, 5).toString("latin1") === "%PDF-";
  const ownership = isPdf ? { name, pdfPages: gzipSync(JSON.stringify(await pdfPages(buf))).toString("base64") } : { name, csv: buf.toString("utf8") };
  const res = await fetch(`${app}/api/cron/ingest-idx`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ ownership }) });
  const text = await res.text();
  console.log(`${name}: ${res.status} ${text}`);
  return res.ok;
}

const files = (dir) => readdirSync(dir).filter((f) => /(kepemilikan|ownership)/i.test(f) && /\.(pdf|csv)$/i.test(f)).map((f) => join(dir, f));
async function sweep(dir) {
  for (const f of files(dir)) {
    const key = `${f}:${statSync(f).mtimeMs}`;
    if (seen[key]) continue;
    try { if (await send(basename(f), readFileSync(f))) { seen[key] = Date.now(); writeFileSync(STATE, JSON.stringify(seen)); } }
    catch (e) { console.error(`${basename(f)}: gagal, ${e instanceof Error ? e.message : e}`); }
  }
}

if (opt("--watch")) {
  const dir = opt("--watch");
  console.log(`Memantau ${dir} (Ctrl+C untuk berhenti)`);
  await sweep(dir);
  setInterval(() => sweep(dir).catch(() => {}), 60_000);
} else if (opt("--url")) {
  const r = await fetch(opt("--url"), { headers: { "user-agent": "Mozilla/5.0" } });
  const buf = Buffer.from(await r.arrayBuffer());
  if (!r.ok || /just a moment|cloudflare/i.test(buf.subarray(0, 4000).toString("utf8"))) { console.error(`Unduhan ditolak (${r.status}). Simpan PDF dari browser lalu kirim berkasnya.`); process.exit(1); }
  process.exit((await send(basename(new URL(opt("--url")).pathname) || "ownership.pdf", buf)) ? 0 : 1);
} else {
  const f = args.find((a) => !a.startsWith("--") && existsSync(a));
  if (!f) { console.error("Pakai: node kirim-kepemilikan.mjs <berkas.pdf|csv> | --watch <folder> | --url <alamat>"); process.exit(1); }
  process.exit((await send(basename(f), readFileSync(f))) ? 0 : 1);
}
