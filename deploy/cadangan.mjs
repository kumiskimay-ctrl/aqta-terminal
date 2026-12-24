// Cadangan harian database Upstash ke server, dan pemulihannya.
//   node cadangan.mjs simpan   <folder>
//   node cadangan.mjs pulihkan <berkas.json.gz>   (hanya mengisi kunci yang hilang, tidak menimpa)
import { readFileSync, writeFileSync, readdirSync, unlinkSync, mkdirSync, renameSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import { join } from "node:path";

const { UPSTASH_REDIS_REST_URL: URL_, UPSTASH_REDIS_REST_TOKEN: TOKEN } = process.env;
const unquote = (v) => (v ?? "").trim().replace(/^(["'])(.*)\1$/, "$2");
const SIMPAN_HARI = 30;

async function pipeline(commands) {
  const res = await fetch(`${unquote(URL_).replace(/\/$/, "")}/pipeline`, {
    method: "POST",
    headers: { authorization: `Bearer ${unquote(TOKEN)}`, "content-type": "application/json" },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Upstash menjawab ${res.status}`);
  return (await res.json()).map((r) => {
    if (r.error) throw new Error(r.error);
    return r.result;
  });
}
const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, (i + 1) * n));

async function simpan(folder) {
  const keys = new Set();
  let cursor = "0";
  do {
    const [[next, page]] = await pipeline([["SCAN", cursor, "COUNT", 500]]);
    cursor = String(next);
    page.forEach((k) => keys.add(k));
  } while (cursor !== "0");

  const items = [];
  const dilewati = [];
  for (const group of chunks([...keys], 100)) {
    const meta = await pipeline(group.flatMap((k) => [["TYPE", k], ["PTTL", k]]));
    const rows = group.map((key, i) => ({ key, type: meta[i * 2], ttl: Number(meta[i * 2 + 1]) }));
    const readable = rows.filter((r) => r.type === "string" || r.type === "set");
    rows.filter((r) => r.type !== "string" && r.type !== "set" && r.type !== "none").forEach((r) => dilewati.push(`${r.key} (${r.type})`));
    if (!readable.length) continue;
    const values = await pipeline(readable.map((r) => [r.type === "set" ? "SMEMBERS" : "GET", r.key]));
    readable.forEach((r, i) => {
      if (values[i] === null) return;
      items.push({ k: r.key, t: r.type, v: values[i], exp: r.ttl > 0 ? Date.now() + r.ttl : null });
    });
  }
  // Database kosong hampir pasti berarti salah pengaturan: jangan buang cadangan lama.
  if (!items.length) throw new Error("Tidak ada data terbaca. Cadangan lama dibiarkan.");

  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = join(folder, `aqta-${new Date().toISOString().slice(0, 10)}.json.gz`);
  writeFileSync(`${file}.tmp`, gzipSync(JSON.stringify({ dibuat: new Date().toISOString(), items })), { mode: 0o600 });
  renameSync(`${file}.tmp`, file);
  readdirSync(folder).filter((f) => /^aqta-\d{4}-\d{2}-\d{2}\.json\.gz$/.test(f)).sort().slice(0, -SIMPAN_HARI).forEach((f) => unlinkSync(join(folder, f)));
  console.log(`${new Date().toISOString()} cadangan OK: ${items.length} data -> ${file}`);
  if (dilewati.length) throw new Error(`Jenis data tidak dikenal, belum tercadang: ${dilewati.join(", ")}`);
}

async function pulihkan(file) {
  const { items, dibuat } = JSON.parse(gunzipSync(readFileSync(file)).toString("utf8"));
  const now = Date.now();
  const hidup = items.filter((x) => !x.exp || x.exp > now);
  let diisi = 0;
  for (const group of chunks(hidup, 100)) {
    const ada = await pipeline(group.map((x) => ["EXISTS", x.k]));
    const commands = group.filter((_, i) => !Number(ada[i])).flatMap((x) => {
      diisi++;
      const sisa = x.exp ? x.exp - now : null;
      if (x.t === "string") return [sisa ? ["SET", x.k, x.v, "PX", sisa] : ["SET", x.k, x.v]];
      if (!x.v.length) return [];
      return [["SADD", x.k, ...x.v], ...(sisa ? [["PEXPIRE", x.k, sisa]] : [])];
    });
    if (commands.length) await pipeline(commands);
  }
  console.log(`Cadangan ${dibuat}: ${diisi} data dipulihkan, ${items.length - diisi} dilewati (sudah ada atau kedaluwarsa).`);
}

const [aksi, target] = process.argv.slice(2);
if (!URL_ || !TOKEN) throw new Error("UPSTASH_REDIS_REST_URL / _TOKEN belum diisi di .env");
if (aksi === "simpan" && target) await simpan(target);
else if (aksi === "pulihkan" && target) await pulihkan(target);
else throw new Error("Pakai: cadangan.mjs simpan <folder> | pulihkan <berkas>");
