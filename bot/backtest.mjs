// Uji data lama untuk mesin yang sama dengan bot.
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DEFAULT_CONFIG as C } from "@/server/bot/config";
import { replay } from "@/server/bot/report";
import { fetchBars, topCoins } from "./market.mjs";

const DIR = process.env.BOT_DATA || "bot-data";
mkdirSync(DIR, { recursive: true });
const data = await fetchBars([...new Set(["BTC", ...(await topCoins(30))])], true);
const brake = await replay(data, C);
const free = await replay(data, { ...C, maxDrawdown: 1, dailyLossLimit: 1 }); // hanya pembanding
const out = path.join(DIR, "backtest.json");
writeFileSync(out + ".tmp", JSON.stringify({ version: 2, at: Date.now(), coins: Object.keys(data).length, brake, free }));
renameSync(out + ".tmp", out);
const pct = (v) => `${(v * 100).toFixed(1)}%`;
console.log(`[uji] ${Object.keys(data).length} koin, ${brake.days} hari, ${brake.trades} transaksi. Bot ${pct(brake.ret)} (turun ${pct(brake.maxDd)}), 2 tahun terakhir ${pct(brake.recent)}. Beli BTC ${pct(brake.buyHold)} (turun ${pct(brake.buyHoldDd)}).`);
process.exit(0);
