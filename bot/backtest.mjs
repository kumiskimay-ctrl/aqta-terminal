// Uji data lama untuk mesin yang sama dengan bot: kecepatan yang dipakai, lalu perbandingan dengan kecepatan lain.
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DEFAULT_CONFIG as C, isTf, MAJORS, TIMEFRAMES } from "@/server/bot/config";
import { replay } from "@/server/bot/report";
import { fetchBars, topCoins } from "./market.mjs";

const DIR = process.env.BOT_DATA || "bot-data";
mkdirSync(DIR, { recursive: true });
const tf = isTf(process.env.BOT_TF) ? process.env.BOT_TF : "1h";
const universe = process.env.BOT_UNIVERSE === "all" ? "all" : "majors";
const coins = universe === "all" ? [...new Set([...MAJORS, ...(await topCoins(30))])] : MAJORS;
const pct = (v) => `${(v * 100).toFixed(1)}%`;
const out = path.join(DIR, "backtest.json");
const result = { version: 4, universe, tf, at: Date.now(), coins: 0, brake: null, free: null, compare: [] };
const save = () => { writeFileSync(out + ".tmp", JSON.stringify(result)); renameSync(out + ".tmp", out); };
const report = (name, s) => {
  console.log(`[uji ${name}] ${s.days} hari, ${s.trades} transaksi. Bot ${pct(s.ret)} (turun ${pct(s.maxDd)}, biaya ${pct(s.fees)}). Beli BTC ${pct(s.buyHold)}.`);
  result.compare.push({ tf: name, days: s.days, ret: s.ret, maxDd: s.maxDd, trades: s.trades, fees: s.fees, killed: !!s.killed });
};

{
  const data = await fetchBars(coins, tf, TIMEFRAMES[tf].testDays);
  result.coins = Object.keys(data).length;
  result.brake = await replay(data, C);
  result.free = await replay(data, { ...C, maxDrawdown: 1, dailyLossLimit: 1 }); // hanya pembanding
  report(tf, result.brake);
  save();
}
for (const other of ["1h", "4h", "1d"].filter((x) => x !== tf)) {
  try {
    report(other, await replay(await fetchBars(coins, other, TIMEFRAMES[other].testDays), C));
    save();
  } catch (e) { console.log(`[uji ${other}] gagal: ${e.message}`); }
}
process.exit(0);
