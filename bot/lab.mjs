// Laboratorium: mengadu strategi pada data asli. Hanya membaca data publik, tidak bisa mengirim order.
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CANDIDATES, COSTS, judge } from "@/server/bot/lab";
import { quantReport } from "@/server/quant/report";

const DIR = process.env.BOT_DATA || "bot-data";
const FILE = path.join(DIR, "lab.json");
mkdirSync(DIR, { recursive: true });
const rows = [];
const save = (done) => {
  writeFileSync(FILE + ".tmp", JSON.stringify({ at: Date.now(), done, total: CANDIDATES.length, rows }));
  renameSync(FILE + ".tmp", FILE);
};
save(false);
for (const c of CANDIDATES) {
  const coin = c.coinB ? `${c.coin}/${c.coinB}` : ["xsmom", "rotation"].includes(c.strategy) ? "banyak koin" : c.coin;
  try {
    rows.push(judge(await quantReport({ ...c, ...COSTS }), coin));
  } catch (e) {
    rows.push({ name: c.strategy, coin, passed: false, failed: [], error: String(e.message).slice(0, 160) });
  }
  const r = rows.at(-1);
  console.log(`[lab] ${r.name} ${coin}: ${r.error ? `gagal (${r.error})` : r.passed ? "LULUS" : `tidak lulus (${r.failed.join(", ")})`}`);
  save(false);
}
save(true);
console.log(`[lab] selesai: ${rows.filter((r) => r.passed).length} dari ${rows.length} lulus`);
process.exit(0);
