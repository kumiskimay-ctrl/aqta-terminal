// Pekerja bot 24/7. PAPER selalu jalan; uang asli hanya bila semua syarat di src/server/bot/gate.ts terpenuhi.
//   node --import ./tests/_register.mjs bot/worker.mjs            jalan terus
//   ... bot/worker.mjs backtest | status | reset | reset-live
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { DEFAULT_CONTROL, sanitizeControl, TIMEFRAMES, toConfig } from "@/server/bot/config";
import { closeAll, decideCycle, guard, PaperBroker } from "@/server/bot/engine";
import { liveGate } from "@/server/bot/gate";
import { initialState, markAll, recordEquity, useTimeframe } from "@/server/bot/portfolio";
import { decide, MIN_BARS } from "@/server/bot/strategy";
import { syncLive } from "@/server/bot/sync";
import { TokoBroker, TokoClient } from "@/server/bot/tokocrypto";
import { fetchBars, fetchPrices, topCoins } from "./market.mjs";

const DIR = process.env.BOT_DATA || "bot-data";
const CONTROL = path.join(process.env.BOT_CONTROL || DIR, "control.json");
const STOP = path.join(DIR, "STOP");
const DAY = 86_400_000;
mkdirSync(DIR, { recursive: true });

const file = (name) => path.join(DIR, name);
const readJson = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null); // berkas rusak = galat, jangan mulai ulang diam-diam
const writeJson = (p, v) => { writeFileSync(p + ".tmp", JSON.stringify(v)); renameSync(p + ".tmp", p); };
const control = () => {
  let c = DEFAULT_CONTROL;
  try { c = sanitizeControl(readJson(CONTROL) ?? {}); } catch { console.log("control.json rusak, posisi baru ditahan"); c = { ...DEFAULT_CONTROL, running: false }; }
  return existsSync(STOP) ? { ...c, emergency: true } : c;
};

async function notify(text) {
  console.log(text);
  const { TELEGRAM_BOT_TOKEN: tok, TELEGRAM_CHAT_ID: chat } = process.env;
  if (!tok || !chat) return;
  try {
    await fetch(`https://api.telegram.org/bot${tok}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ chat_id: chat, text }), signal: AbortSignal.timeout(8000) });
  } catch { console.log("Telegram gagal terkirim"); }
}

const client = process.env.TOKO_API_KEY && process.env.TOKO_API_SECRET ? new TokoClient(process.env.TOKO_API_KEY, process.env.TOKO_API_SECRET) : null;
let market = null; // { data, t, at, tf }
let info = { market: null, decisions: [] };
let gate = null, liveNote = "", lastScan = Date.now(), lastTf = "";

async function refreshMarket(tf, force) {
  const iv = TIMEFRAMES[tf].ms;
  // ambil ulang begitu lilin berikutnya seharusnya sudah tutup
  if (!force && market?.tf === tf && Date.now() - market.at < 14 * 60_000 && Date.now() < market.t + 2 * iv + 5_000) return;
  const held = ["state-paper.json", "state-live.json"].flatMap((f) => Object.keys(readJson(file(f))?.positions ?? {}));
  const coins = [...new Set(["BTC", ...held, ...(await topCoins(30))])];
  const data = await fetchBars(coins, tf);
  if (!data.BTC || data.BTC.length < MIN_BARS) throw new Error("data BTC tidak tersedia");
  const t = data.BTC.at(-1).t;
  if (Date.now() - (t + iv) > Math.max(2 * iv, 30 * 60_000)) throw new Error("data harga basi, tidak mengambil keputusan");
  market = { data, t, at: Date.now(), tf };
}

function makeCtx(name, cfg, broker, s) {
  return {
    cfg, broker,
    save: () => writeJson(file(`state-${name}.json`), s),
    log: (f) => {
      appendFileSync(file(`ledger-${name}.jsonl`), JSON.stringify({ mode: name.toUpperCase(), ...f }) + "\n");
      void notify(`[${name.toUpperCase()}] ${f.reason}: ${f.side === "buy" ? "BELI" : "JUAL"} ${f.coin} @ ${f.price}${f.pnl === undefined ? "" : ` (hasil ${f.pnl.toFixed(2)} USDT)`}`);
    },
  };
}
const bars = (prices) => Object.fromEntries(Object.entries(prices).map(([k, c]) => [k, { o: c, h: c, l: c, c }]));

/** Satu putaran untuk satu akun: jaga posisi, lalu keputusan harian. */
async function run(name, s, ctx, prices, c, open, mkt) {
  const killedBefore = s.killed, now = Date.now();
  ctx.quote = prices;
  useTimeframe(s, c.tf, now);
  if (mkt?.tf !== c.tf) mkt = null; // data kecepatan lama tidak dipakai memutuskan
  // buku atau saldo tidak bisa dipercaya: jangan menjual apa pun secara otomatis
  if (s.killed?.includes("periksa bursa") && !c.emergency) return ctx.save();
  if (c.emergency) for (const [k, p] of Object.entries(s.positions)) p.mark = prices[k] ?? p.mark;
  if (c.emergency) await closeAll(s, ctx, now, "tombol darurat");
  else await guard(s, ctx, bars(prices), now);
  if (mkt && !c.emergency && !s.pending) await decideCycle(s, ctx, mkt.data, mkt.t, open && c.running);
  recordEquity(s, now);
  ctx.save();
  if (s.killed && !killedBefore) await notify(`[${name.toUpperCase()}] BOT BERHENTI: ${s.killed}`);
}

async function paper(prices, c) {
  const cfg = toConfig(c, process.env.BOT_SHORT === "1");
  let s = readJson(file("state-paper.json"));
  if (!s || c.resetAt > s.createdAt) {
    if (s) for (const f of ["state-paper.json", "ledger-paper.jsonl"]) if (existsSync(file(f))) renameSync(file(f), file(`${f}.${Date.now()}.bak`));
    s = initialState(c.capital, Date.now());
  }
  await run("paper", s, makeCtx("paper", cfg, new PaperBroker(cfg), s), prices, c, true, market);
}

async function live(prices, c) {
  let s = readJson(file("state-live.json"));
  const wanted = process.env.BOT_MODE === "live";
  let canTrade = false, broker = null;
  liveNote = "";
  if (client && (wanted || s)) {
    try {
      const account = await client.account();
      canTrade = account.canTrade;
      broker = new TokoBroker(client, await client.symbols(), toConfig(c).feeRate);
      if (!s && wanted && (account.bal.USDT?.free ?? 0) < c.capital) liveNote = "Saldo USDT di bursa kurang dari modal yang ditetapkan";
    } catch (e) { liveNote = `Bursa tidak bisa dihubungi: ${e.message}`; }
  }
  const p = readJson(file("state-paper.json")), test = readJson(file("backtest.json"));
  gate = liveGate({
    mode: process.env.BOT_MODE, confirm: process.env.BOT_LIVE_CONFIRM, hasKeys: !!client, keyNoWithdraw: process.env.BOT_KEY_NO_WITHDRAW, canTrade,
    // syarat dihitung hanya untuk kecepatan yang sedang dipakai
    paperDays: p?.tf === c.tf ? (Date.now() - p.tfSince) / DAY : 0, paperTrades: p?.tf === c.tf ? p.closed - p.closedBase : 0,
    paperReturn: p?.tf === c.tf ? p.equity / p.equityBase - 1 : 0, paperKilled: !!p?.killed,
    backtestRecent: test?.tf === c.tf && test.brake?.days >= 365 ? test.brake.recent : null,
  });
  if (!broker || (!s && (!gate.open || liveNote))) return;
  if (!s) s = initialState(c.capital, Date.now());
  // modal diubah pemilik saat tidak ada posisi
  if (c.capital !== s.capital && !Object.keys(s.positions).length && !s.pending) {
    const d = c.capital - s.capital;
    s.capital = c.capital; s.cash += d; s.peak += d; s.dayStart += d; markAll(s);
  }
  const cfg = toConfig(c, false); // spot: tidak ada short
  const ctx = makeCtx("live", cfg, broker, s);
  await syncLive(s, broker, ctx.save, ctx.log, Date.now(), cfg);
  if (s.pending) return;
  // hanya koin yang memang ada di bursa; posisi yang sudah ada tetap dijaga walau kunci tertutup
  const listed = market && { ...market, data: Object.fromEntries(Object.entries(market.data).filter(([k]) => k === "BTC" || broker.rules[k])) };
  await run("live", s, ctx, prices, c, gate.open, listed);
}

async function tick(minute) {
  let error = "";
  const c = control();
  const scan = c.scanAt > lastScan;
  if (scan) lastScan = c.scanAt;
  try { await refreshMarket(c.tf, scan); } catch (e) { error = e.message; }
  if (lastTf !== c.tf) { lastTf = c.tf; if (minute) backtest(c.tf); }
  const coins = new Set(["BTC"]);
  for (const f of ["state-paper.json", "state-live.json"]) for (const k of Object.keys(readJson(file(f))?.positions ?? {})) coins.add(k);
  if (market?.tf === c.tf) for (const d of info.decisions) if (d.action === "LONG" || d.action === "SHORT") coins.add(d.coin);
  let prices = {};
  try { prices = await fetchPrices([...coins]); } catch (e) { error ||= `harga terkini gagal: ${e.message}`; }
  if (market?.tf === c.tf) {
    const s = readJson(file("state-paper.json"));
    const held = Object.fromEntries(Object.entries(s?.positions ?? {}).map(([k, p]) => [k, Math.sign(p.qty)]));
    const res = decide(market.data, market.t, toConfig(c, process.env.BOT_SHORT === "1"), held);
    info = { market: res.market, decisions: res.decisions.map(({ coin, action, why }) => ({ coin, action, why })) };
    // harga untuk koin yang akan dibeli
    const need = res.decisions.filter((d) => (d.action === "LONG" || d.action === "SHORT") && !prices[d.coin]).map((d) => d.coin);
    if (need.length) try { Object.assign(prices, await fetchPrices(need)); } catch { /* dipakai harga penutupan */ }
  }
  // tanpa harga terkini, posisi tetap dijaga oleh stop di bursa; latihan menunggu
  if (Object.keys(prices).length || c.emergency) {
    try { await paper(prices, c); } catch (e) { error ||= `latihan: ${e.message}`; }
    try { await live(prices, c); } catch (e) { error ||= `uang asli: ${e.message}`; }
  }
  if (error) console.log("Gagal:", error);
  writeJson(file("status.json"), { at: Date.now(), tf: c.tf, scannedAt: market?.at ?? 0, scanned: market ? Object.keys(market.data).length : 0, mode: existsSync(file("state-live.json")) ? "live" : "paper", running: c.running, emergency: c.emergency, ...info, gate: gate?.checks ?? [], note: liveNote, error });
}

// pekerjaan berat di proses terpisah agar penjagaan posisi tidak tertahan
const jobs = new Set();
function job(script, output, fresh, env = {}) {
  if (jobs.has(script)) return;
  let j = null;
  try { j = readJson(file(output)); } catch { /* hitung ulang */ }
  if (j && fresh(j, (Date.now() - j.at) / DAY)) return;
  jobs.add(script);
  spawn(process.execPath, ["--max-old-space-size=700", "--import", "./tests/_register.mjs", script], { stdio: "inherit", env: { ...process.env, ...env } })
    .on("error", (e) => console.log(`${script} gagal:`, e.message))
    .on("close", () => jobs.delete(script));
}
const backtest = (tf) => job("bot/backtest.mjs", "backtest.json", (j, age) => j.version === 3 && j.tf === tf && age < 7, { BOT_TF: tf });
const lab = () => job("bot/lab.mjs", "lab.json", (j, age) => age < (j.done && j.rows.some((r) => !r.error) ? 7 : 1));

const cmd = process.argv[2];
if (cmd === "status") console.log(JSON.stringify({ paper: readJson(file("state-paper.json")), live: readJson(file("state-live.json")) }, null, 2));
else if (cmd === "reset" || cmd === "reset-live") {
  const name = cmd === "reset" ? "paper" : "live";
  const s = readJson(file(`state-${name}.json`));
  if (name === "live" && s && (Object.keys(s.positions).length || s.pending)) console.log("Masih ada posisi atau order uang asli. Tutup dulu (tombol darurat).");
  else { for (const f of [`state-${name}.json`, `ledger-${name}.jsonl`]) if (existsSync(file(f))) renameSync(file(f), file(`${f}.${Date.now()}.bak`)); console.log(`Catatan ${name} diulang.`); }
} else if (cmd === "backtest") { process.env.BOT_TF ||= control().tf; await import("./backtest.mjs"); }
else {
  await notify(`[BOT] menyala. Mode diminta: ${process.env.BOT_MODE === "live" ? "LIVE (terkunci sampai semua syarat lulus)" : "PAPER"}`);
  for (let minute = 0; ; minute++) {
    const start = Date.now();
    try {
      await tick(minute);
      if (minute % 60 === 0) {
        backtest(control().tf);
        lab();
      }
    } catch (e) { console.log("Gagal:", e.message); }
    await new Promise((r) => setTimeout(r, Math.max(5_000, 60_000 - (Date.now() - start))));
  }
}
