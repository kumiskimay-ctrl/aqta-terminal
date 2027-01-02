// Pemeriksaan dengan data bursa ASLI (publik). Hanya membaca: tidak ada order, tidak mengubah akun.
import { DEFAULT_CONTROL, futuresConfig } from "@/server/bot/config";
import { markFeed } from "./futures-data.mjs";
import { createScanner } from "./scan.mjs";

const start = Date.now(), feed = markFeed();
const scanner = createScanner({ feed });
await scanner.refresh(futuresConfig(DEFAULT_CONTROL), {}, true);
const r = scanner.report(), rules = scanner.rules();
const fail = [];
if (r.error) fail.push(r.error);
if (!r.total) fail.push("tidak ada kontrak terbaca");
if (r.rows.length !== r.total) fail.push(`tidak semua kontrak tampil (${r.rows.length}/${r.total})`);
if (!r.analyzed) fail.push("tidak ada koin yang dianalisis");
const tradable = Object.entries(rules).filter(([, x]) => !x.excluded);
const noRule = tradable.filter(([, x]) => !(x.stepSize > 0 && x.tickSize > 0 && x.minNotional > 0)).map(([c]) => c);
if (noRule.length) fail.push(`aturan presisi tidak lengkap: ${noRule.slice(0, 10).join(", ")}`);
const why = {};
for (const x of r.rows) if (!x.side) { const k = x.why.replace(/\(.*\)/, "").trim(); why[k] = (why[k] ?? 0) + 1; }
const full = r.rows.filter((x) => x.tf?.["5m"] !== undefined && x.tf?.["1d"] !== undefined).length;

console.log(`Sumber harga   : ${feed.source()}`);
console.log(`Kontrak        : ${r.total} (aktif ${r.active})`);
console.log(`Dianalisis     : ${r.analyzed} (lengkap 5m sampai 1d: ${full})`);
console.log(`Layak sekarang : ${r.eligible} ${r.rows.filter((x) => x.side).slice(0, 10).map((x) => `${x.coin} ${x.side}`).join(", ")}`);
console.log(`Acuan pasar    : ${r.reference}`);
console.log("Alasan tidak layak:");
for (const [k, n] of Object.entries(why).sort((a, b) => b[1] - a[1])) console.log(`  ${n} koin: ${k}`);
console.log(`Lama pindai    : ${Math.round((Date.now() - start) / 1000)} detik`);
console.log(fail.length ? `CEK-GAGAL: ${fail.join(" | ")}` : "CEK-OK: data bursa asli terbaca. Ini cek data, bukan bukti untung.");
feed.close();
process.exit(fail.length ? 1 : 0);
