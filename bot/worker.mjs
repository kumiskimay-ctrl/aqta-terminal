// Pekerja bot mode PAPER. Tidak punya API key dan tidak bisa mengirim order.
//   node --import ./tests/_register.mjs bot/worker.mjs            jalan terus
//   ... bot/worker.mjs backtest | status | reset
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { DEFAULT_CONFIG as C, closeAll, initialState, step, warmup } from "@/server/bot/engine";
import { replay } from "@/server/bot/report";
import { spotHistory } from "@/server/quant/data";

const COINS = (process.env.BOT_COINS || "BTC,ETH").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
const DIR = process.env.BOT_DATA || "bot-data";
const STATE = path.join(DIR, "state.json"), LEDGER = path.join(DIR, "ledger.jsonl"), STOP = path.join(DIR, "STOP");
const DAY = 86_400_000;
mkdirSync(DIR, { recursive: true });

const load = () => (existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")) : initialState(C)); // berkas rusak = berhenti, jangan mulai ulang diam-diam
const save = (s) => { writeFileSync(STATE + ".tmp", JSON.stringify(s, null, 1)); renameSync(STATE + ".tmp", STATE); };

async function notify(text) {
  console.log(text);
  const { TELEGRAM_BOT_TOKEN: tok, TELEGRAM_CHAT_ID: chat } = process.env;
  if (!tok || !chat) return;
  try {
    await fetch(`https://api.telegram.org/bot${tok}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ chat_id: chat, text }), signal: AbortSignal.timeout(8000) });
  } catch { console.log("Telegram gagal terkirim"); }
}

async function history() {
  const out = {};
  for (const coin of COINS) {
    const s = await spotHistory(coin, "1d");
    out[coin] = s.t.map((t, i) => ({ t, o: s.o[i], h: s.h[i], l: s.l[i], c: s.c[i] }));
  }
  return out;
}

// tombol darurat diperiksa tiap menit, tidak bergantung pada data harga
async function emergency() {
  if (!existsSync(STOP)) return;
  const r = closeAll(load(), C, Date.now(), "tombol darurat");
  if (!r.fills.length) return;
  for (const f of r.fills) appendFileSync(LEDGER, JSON.stringify({ mode: "PAPER", ...f }) + "\n");
  save(r.state);
  await notify(`[PAPER] tombol darurat: ${r.fills.length} posisi ditutup, modal latihan ${r.state.equity.toFixed(2)} USDT`);
}

async function tick() {
  const data = await history();
  let s = load();
  const halt = existsSync(STOP);
  // hanya bar yang sudah dimiliki SEMUA koin
  const end = Math.min(...Object.values(data).map((b) => b[b.length - 1].t));
  if (Date.now() - (end + DAY) > 2 * DAY) return notify("Data harga basi, tidak mengambil keputusan.");
  const first = s.lastT ? s.lastT + DAY : end; // mulai dari hari ini, bukan dari masa lalu
  for (let t = first; t <= end; t += DAY) {
    const hist = Object.fromEntries(COINS.map((k) => [k, data[k].filter((b) => b.t <= t).slice(-warmup(C) - 1)]));
    const r = step(s, hist, C, t, halt);
    if (r.state === s) continue;
    s = r.state;
    for (const f of r.fills) appendFileSync(LEDGER, JSON.stringify({ mode: "PAPER", ...f }) + "\n");
    save(s);
    const lines = r.fills.map((f) => `${f.reason}: ${f.coin} @ ${f.price.toFixed(2)}${f.pnl === undefined ? "" : ` (hasil ${f.pnl.toFixed(2)})`}`);
    await notify([`[PAPER] ${new Date(t).toISOString().slice(0, 10)} modal latihan ${s.equity.toFixed(2)} USDT`, ...(lines.length ? lines : ["tidak ada transaksi"]), ...(s.killed ? [`BOT BERHENTI: ${s.killed}`] : []), ...(halt ? ["Tombol darurat aktif"] : [])].join("\n"));
  }
}

async function backtestText() {
  const data = await history();
  const r = replay(data, C);
  const free = replay(data, { ...C, maxDrawdown: 1 }); // hanya untuk menilai aturan; bot latihan tetap memakai rem
  writeFileSync(path.join(DIR, "backtest.json"), JSON.stringify({ coins: COINS, brake: r, free }));
  return `Koin ${COINS.join(", ")} | ${r.days} hari | ${r.trades} transaksi tertutup\nBot             : hasil ${pct(r.ret)}, turun terdalam ${pct(r.maxDd)}, menang ${pct(r.winRate)}${r.killed ? `, BERHENTI (${r.killed})` : ""}\nBeli lalu diam  : hasil ${pct(r.buyHold)}, turun terdalam ${pct(r.buyHoldDd)}`;
}

// laboratorium diulang tiap 7 hari (besoknya bila belum tuntas), di proses terpisah agar bot tidak tertahan
let labRunning = false;
function lab() {
  if (labRunning) return;
  const file = path.join(DIR, "lab.json");
  if (existsSync(file)) {
    const j = JSON.parse(readFileSync(file, "utf8"));
    const complete = j.done && j.rows.some((r) => !r.error);
    if (Date.now() - j.at < (complete ? 7 : 1) * DAY) return;
  }
  labRunning = true;
  spawn(process.execPath, ["--import", "./tests/_register.mjs", "bot/lab.mjs"], { stdio: "inherit" })
    .on("error", (e) => console.log("Laboratorium gagal:", e.message))
    .on("close", () => { labRunning = false; });
}

const cmd = process.argv[2];
const pct = (v) => (v === null ? "-" : `${(v * 100).toFixed(1)}%`);
if (cmd === "status") console.log(JSON.stringify(load(), null, 2));
else if (cmd === "reset") { for (const f of [STATE, LEDGER]) if (existsSync(f)) renameSync(f, `${f}.${Date.now()}.bak`); rmSync(STOP, { force: true }); console.log("Modal latihan diulang dari awal."); }
else if (cmd === "backtest") console.log(await backtestText());
else {
  await notify(`[PAPER] bot latihan menyala: ${COINS.join(", ")}`);
  try {
    const text = await backtestText();
    writeFileSync(path.join(DIR, "backtest.txt"), text);
    await notify(`Uji data lama\n${text}`);
  } catch (e) { console.log("Uji data lama gagal:", e.message); }
  for (let minute = 0; ; minute++) {
    try {
      await emergency();
      if (minute % 15 === 0) await tick();
      if (minute % 60 === 0) lab();
    } catch (e) { console.log("Gagal:", e.message); }
    await new Promise((r) => setTimeout(r, 60_000));
  }
}
