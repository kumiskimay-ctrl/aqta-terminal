// Pemantau terpisah dari bot: bila bot berhenti melapor, kirim peringatan Telegram. Hanya membaca.
import { readFileSync } from "node:fs";
import path from "node:path";
import { OFFLINE_AFTER, watch } from "@/server/bot/ops";
import { flush, send, telegramOn } from "./telegram.mjs";

const FILE = path.join(process.env.BOT_DATA || "bot-data", "status.json");
const after = Number(process.env.BOT_STALE_SECONDS) * 1000 || OFFLINE_AFTER;
const every = Number(process.env.BOT_MONITOR_SECONDS) * 1000 || 60_000;
const startedAt = Date.now();
let memory = {};
process.on("SIGTERM", () => process.exit(0));
console.log(`[pemantau] menyala. Telegram ${telegramOn() ? "aktif" : "belum diatur"}`);
for (;;) {
  let beat = null;
  try { beat = JSON.parse(readFileSync(FILE, "utf8")).at; } catch { /* belum ada laporan */ }
  const { next, message } = watch(memory, beat, Date.now(), startedAt, after);
  memory = next;
  if (message) await send(message);
  else await flush();
  await new Promise((r) => setTimeout(r, every));
}
