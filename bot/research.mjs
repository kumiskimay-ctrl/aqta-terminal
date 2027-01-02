// Riset keunggulan pada data pasar asli. Hanya membaca data publik, tidak bisa mengirim order.
//   node --import ./tests/_register.mjs bot/research.mjs
import { appendFileSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DEFAULT_CONTROL, futuresConfig, MAJORS, TIMEFRAMES } from "@/server/bot/config";
import { align, benchmarks, FAMILIES, judgeEngine, judgeRow, NOT_TESTED, testEngine, testFamily, testRotation } from "@/server/bot/research";
import { everTop, judgeScanner, testScanner } from "@/server/bot/scan-research";
import { allCoins, fetchBars } from "./market.mjs";

try { os.setPriority(10); } catch { /* tidak apa-apa */ } // website didahulukan
const DIR = process.env.BOT_DATA || "bot-data";
const FILE = path.join(DIR, "research.json");
mkdirSync(DIR, { recursive: true });
/** riwayat uji per kecepatan (0 = semua). 15 menit dibatasi agar muat di memori, tetap mencakup pasar turun 2022. */
const HISTORY = { "15m": 2200, "1h": 0, "4h": 0, "1d": 0 };
const run = Date.now(), trials = [], pending = [], scanners = [], engines = [], pairs = {}, errors = [], futures = [];
const out = { version: 3, at: run, done: false, trials: 0, engine: {}, futures: {}, scanner: {}, rows: [], bench: [], data: {}, notTested: NOT_TESTED, errors };
const log = (e) => appendFileSync(path.join(DIR, "experiments.jsonl"), JSON.stringify({ run, ...e }) + "\n");
const save = () => {
  out.trials = trials.length;
  out.engine = Object.fromEntries(engines.map((p) => [p.tf, judgeEngine(p, trials)]));
  out.futures = Object.fromEntries(futures.map((p) => [p.tf, judgeEngine(p, trials)]));
  out.scanner = Object.fromEntries(scanners.map((p) => [p.tf, judgeScanner(p, trials)]));
  out.rows = pending.map((p) => judgeRow(p, trials));
  out.bench = Object.keys(pairs).flatMap((tf) => benchmarks(tf, pairs[tf], pending) ?? []);
  writeFileSync(FILE + ".tmp", JSON.stringify(out));
  renameSync(FILE + ".tmp", FILE);
};
const step = async (name, fn) => {
  const start = Date.now();
  try { await fn(); console.log(`[riset] ${name} selesai (${Math.round((Date.now() - start) / 1000)} detik)`); }
  catch (e) { errors.push(`${name}: ${String(e.message).slice(0, 160)}`); console.log(`[riset] ${name} gagal: ${e.message}`); }
  save();
};

for (const tf of ["1d", "4h", "1h", "15m"]) {
  let data;
  await step(`data ${tf}`, async () => {
    data = await fetchBars(MAJORS, tf, HISTORY[tf]);
    if (!data.BTC || !data.ETH) { data = null; throw new Error("data BTC/ETH tidak tersedia"); }
    const pair = align(data.BTC, data.ETH);
    pairs[tf] = pair;
    out.data[tf] = { from: pair.t[0], to: pair.t.at(-1), bars: pair.t.length };
  });
  if (!data) continue;
  const perDay = 86_400_000 / TIMEFRAMES[tf].ms;
  await step(`mesin bot ${tf}`, async () => { const p = await testEngine(tf, data, TIMEFRAMES[tf].ms, log, trials); if (p) engines.push(p); });
  await step(`mesin futures ${tf}`, async () => { const p = await testEngine(tf, data, TIMEFRAMES[tf].ms, log, trials, futuresConfig({ ...DEFAULT_CONTROL, tf })); if (p) futures.push(p); });
  for (const f of FAMILIES) await step(`${f.name} ${tf}`, async () => { const p = testFamily(f, tf, pairs[tf], perDay, log, trials); if (p) pending.push(p); });
}
await step("rotasi antar koin", async () => {
  const coins = await allCoins();
  const data = await fetchBars(coins, "1d", 0);
  if (!data.BTC) throw new Error("data BTC tidak tersedia");
  const p = testRotation(data, log, trials);
  if (p) pending.push(p);
});
await step("pemindai seluruh koin", async () => {
  // koin yang PERNAH teramai pada suatu bulan, termasuk yang kini sudah dihapus bursa
  const daily = await fetchBars(await allCoins(), "1d", 1300);
  const picked = everTop(daily);
  if (!picked.length) throw new Error("daftar koin riset kosong");
  const data = await fetchBars(picked, "1h", 1300);
  const p = await testScanner(data, log, trials, futuresConfig({ ...DEFAULT_CONTROL, tf: "1h" }));
  if (p) scanners.push(p);
});
out.done = true;
save();
console.log(`[riset] selesai: ${trials.length} percobaan, ${out.rows.filter((r) => r.passed).length} strategi lulus, mesin lulus pada ${Object.values(out.engine).filter((e) => e.passed).length} kecepatan, memori puncak ${Math.round(process.resourceUsage().maxRSS / 1024)} MB`);
process.exit(0);
