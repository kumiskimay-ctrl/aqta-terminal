// Pekerja bot 24/7. PAPER selalu jalan; uang asli hanya bila semua syarat di src/server/bot/gate.ts terpenuhi.
//   node --import ./tests/_register.mjs bot/worker.mjs            jalan terus
//   ... bot/worker.mjs backtest | research | status | reset | reset-live | telegram-test | telegram-chat-id
import { appendFileSync, closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { DEFAULT_CONTROL, futuresConfig, MAJORS, sanitizeControl, TIMEFRAMES, toConfig } from "@/server/bot/config";
import { BinanceBroker, BinanceClient, orderRequest, stopRequest, syncTestnet } from "@/server/bot/binance";
import { closeAll, decideCycle, guard, PaperBroker } from "@/server/bot/engine";
import { liveGate } from "@/server/bot/gate";
import { applyFunding, initialState, markAll, recordEquity, track, useTimeframe } from "@/server/bot/portfolio";
import { decide, MIN_BARS } from "@/server/bot/strategy";
import { syncLive } from "@/server/bot/sync";
import { TokoBroker, TokoClient } from "@/server/bot/tokocrypto";
import { alerts } from "@/server/bot/ops";
import { fetchBars, fetchFunding, fetchPrices, topCoins } from "./market.mjs";
import { createScanner } from "./scan.mjs";
import { floorStep } from "@/server/bot/tokocrypto";
import { owns, refresh, release, tryLock } from "./lock.mjs";
import { chats, flush, send as notify, telegramOn } from "./telegram.mjs";

const DIR = process.env.BOT_DATA || "bot-data";
const CONTROL = path.join(process.env.BOT_CONTROL || DIR, "control.json");
const STOP = path.join(DIR, "STOP");
const DAY = 86_400_000;
mkdirSync(DIR, { recursive: true });

const file = (name) => path.join(DIR, name);
const readJson = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null); // berkas rusak = galat, jangan mulai ulang diam-diam
// fsync: saldo dan posisi tidak boleh hilang bila VPS mati mendadak
const writeJson = (p, v) => {
  const fd = openSync(p + ".tmp", "w");
  try { writeFileSync(fd, JSON.stringify(v)); fsyncSync(fd); } finally { closeSync(fd); }
  renameSync(p + ".tmp", p);
};
const LOCK = file("worker.lock"), ID = `${process.pid}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const TICK = Math.max(2, Number(process.env.BOT_TICK_SECONDS) || 60) * 1000;
let startedAt = Date.now(), alertMemory = {};
const control = () => {
  let c = DEFAULT_CONTROL;
  try { c = sanitizeControl(readJson(CONTROL) ?? {}); } catch { console.log("control.json rusak, posisi baru ditahan"); c = { ...DEFAULT_CONTROL, running: false }; }
  return existsSync(STOP) ? { ...c, emergency: true } : c;
};

const client = process.env.TOKO_API_KEY && process.env.TOKO_API_SECRET ? new TokoClient(process.env.TOKO_API_KEY, process.env.TOKO_API_SECRET) : null;
// futures hanya testnet (uang mainan); tidak ada jalur uang asli
const demo = process.env.BINANCE_TESTNET_KEY && process.env.BINANCE_TESTNET_SECRET ? new BinanceClient(process.env.BINANCE_TESTNET_KEY, process.env.BINANCE_TESTNET_SECRET) : null;
let testnetNote = "";
let market = null; // { data, t, at, tf }
let info = { market: null, decisions: [] };
let gate = null, liveNote = "", lastScan = Date.now(), lastKey = "", reportDay = null;
const JOURNAL = file("decisions.jsonl");

const MIN_SPOT_VOLUME = Number(process.env.BOT_MIN_VOLUME) || 20_000_000; // semua koin spot di atas volume ini
const SPOT = ["state-paper.json", "state-live.json"]; // koin futures tidak boleh masuk ke data spot
const STATES = ["state-paper.json", "state-live.json", "state-futures.json", "state-testnet.json"];
async function refreshMarket(tf, universe, force) {
  const iv = TIMEFRAMES[tf].ms;
  // ambil ulang begitu lilin berikutnya seharusnya sudah tutup
  if (!force && market?.tf === tf && market.universe === universe && Date.now() - market.at < 14 * 60_000 && Date.now() < market.t + 2 * iv + 5_000) return;
  const held = SPOT.flatMap((f) => Object.keys(readJson(file(f))?.positions ?? {}));
  const coins = [...new Set(universe === "all" ? ["BTC", ...held, ...await topCoins(Infinity, MIN_SPOT_VOLUME)] : [...MAJORS, ...held])] // BTC ikut sebagai acuan arah pasar;
  const data = await fetchBars(coins, tf);
  if (!data.BTC || data.BTC.length < MIN_BARS) throw new Error("data BTC tidak tersedia");
  const t = data.BTC.at(-1).t;
  if (Date.now() - (t + iv) > Math.max(2 * iv, 30 * 60_000)) throw new Error("data harga basi, tidak mengambil keputusan");
  market = { data, t, at: Date.now(), tf, universe };
}

function makeCtx(name, cfg, broker, s) {
  return {
    cfg, broker,
    save: () => writeJson(file(`state-${name}.json`), s),
    log: (f) => {
      appendFileSync(file(`ledger-${name}.jsonl`), JSON.stringify({ mode: name.toUpperCase(), ...f }) + "\n");
      void notify(`[${name.toUpperCase()}] ${f.reason}: ${f.side === "buy" ? "BELI" : "JUAL"} ${f.coin} @ ${f.price}${f.pnl === undefined ? "" : ` (hasil ${f.pnl.toFixed(2)} USDT)`} | saldo ${s.equity.toFixed(2)} USDT`);
    },
  };
}
const bars = (prices) => Object.fromEntries(Object.entries(prices).map(([k, c]) => [k, { o: c, h: c, l: c, c }]));

/** Catatan setiap keputusan (satu baris per lilin per akun). Berkas lama disimpan sekali. */
function journal(mode, t, res, held) {
  if (existsSync(JOURNAL) && statSync(JOURNAL).size > 5_000_000) renameSync(JOURNAL, `${JOURNAL}.1`);
  appendFileSync(JOURNAL, JSON.stringify({ at: Date.now(), t, mode, ...res.market, decisions: res.decisions.map((d) => ({ coin: d.coin, action: d.action, why: d.why, price: d.price, held: held.includes(d.coin) })) }) + "\n");
}

/** Satu putaran untuk satu akun: jaga posisi, lalu keputusan harian. */
async function run(name, s, ctx, prices, c, open, mkt) {
  const killedBefore = s.killed, now = Date.now();
  ctx.quote = prices;
  useTimeframe(s, c.tf, now, c.universe);
  if (mkt?.tf !== c.tf) mkt = null; // data kecepatan lama tidak dipakai memutuskan
  // buku atau saldo tidak bisa dipercaya: jangan menjual apa pun secara otomatis
  if (s.killed?.includes("periksa bursa") && !c.emergency) return ctx.save();
  if (c.emergency) for (const [k, p] of Object.entries(s.positions)) p.mark = prices[k] ?? p.mark;
  if (c.emergency) await closeAll(s, ctx, now, "tombol darurat");
  else await guard(s, ctx, bars(prices), now);
  if (mkt && !c.emergency && !s.pending) {
    const res = await decideCycle(s, ctx, mkt.data, mkt.t, open && c.running);
    if (res) journal(name, mkt.t, res, Object.keys(s.positions));
  }
  recordEquity(s, now);
  track(s, now);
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

let scanner = null, marks = {};
const heldBy = (s) => Object.fromEntries(Object.entries(s?.positions ?? {}).map(([k, p]) => [k, Math.sign(p.qty)]));
/** Perbarui pemindai dan harga mark semua kontrak. Gagal = posisi tetap dijaga, tidak ada posisi baru. */
async function scanMarket(c, force) {
  marks = {};
  if (c.futuresScan !== "all" || (!c.futures && !demo && !existsSync(file("state-futures.json")))) return;
  scanner ??= createScanner({
    onEvent: ({ added, gone }) => void notify(`[BOT] Kontrak futures${added.length ? ` baru: ${added.join(", ")}` : ""}${gone.length ? ` dihentikan: ${gone.join(", ")}` : ""}`),
  });
  const held = { ...heldBy(readJson(file("state-testnet.json"))), ...heldBy(readJson(file("state-futures.json"))) };
  const done = scanner.refresh(futuresConfig(c), held, force);
  if (process.env.BOT_SCAN_WAIT === "1") await done; // hanya untuk uji
  try {
    const all = await scanner.feed.read();
    marks = Object.fromEntries(Object.entries(scanner.rules()).filter(([, r]) => all[r.symbol]).map(([coin, r]) => [coin, all[r.symbol]]));
  } catch (e) { console.log("Harga futures:", e.message); }
  writeJson(file("scan.json"), scanner.report());
}
/** Koin yang dihentikan bursa ditutup pada harga terakhir yang diketahui. */
async function closeDelisted(s, ctx) {
  const rules = scanner?.rules() ?? {};
  if (!Object.keys(rules).length) return; // daftar belum termuat
  for (const [coin, p] of Object.entries(s.positions)) if (!rules[coin] || rules[coin].status !== "TRADING") await closePosition(s, ctx, coin, p.mark, Date.now(), "kontrak dihentikan bursa");
}

/** SHADOW: catat order yang AKAN dikirim ke bursa futures, tanpa mengirim apa pun. */
const shadow = (row) => {
  const f = file("shadow-orders.jsonl");
  if (existsSync(f) && statSync(f).size > 5_000_000) renameSync(f, `${f}.1`);
  appendFileSync(f, JSON.stringify(row) + "\n");
};
class ShadowBroker extends PaperBroker {
  async execute(s, o, t) {
    // aturan bursa (langkah jumlah, jumlah dan nilai minimum) berlaku juga pada latihan
    const r = scanner?.rules()[o.coin];
    if (r) {
      const whole = !o.opens && o.qty >= Math.abs(s.positions[o.coin]?.qty ?? 0);
      let qty = whole ? o.qty : floorStep(o.qty, r.stepSize);
      if (o.opens && r.maxQty > 0) qty = Math.min(qty, r.maxQty);
      if (!whole && (qty <= 0 || qty < r.minQty || (o.opens && qty * o.price < r.minNotional))) return null;
      o = { ...o, qty };
    }
    const fill = await super.execute(s, o, t);
    shadow({ at: t, leverage: o.leverage, marginType: "ISOLATED", order: orderRequest(`${o.coin}USDT`, o, o.qty, "shadow") });
    return fill;
  }
  async protect(s, coin) {
    const p = s.positions[coin];
    if (p?.stop > 0) shadow({ at: Date.now(), stop: stopRequest(`${coin}USDT`, p.qty, Math.abs(p.qty), p.stop, "shadow") });
  }
}

const load = (name, c) => {
  let s = readJson(file(`state-${name}.json`));
  // testnet tidak diulang selagi masih ada posisi atau order di bursa
  const busy = name === "testnet" && s && (Object.keys(s.positions).length || s.pending);
  if (!s || (c.resetAt > s.createdAt && !busy)) {
    if (s) for (const f of [`state-${name}.json`, `ledger-${name}.jsonl`]) if (existsSync(file(f))) renameSync(file(f), file(`${f}.${Date.now()}.bak`));
    s = initialState(c.capital, Date.now());
  }
  return s;
};

/** Latihan futures long/short dengan margin dan likuidasi. Terpisah dari latihan spot. */
async function futures(prices, c) {
  if (!c.futures && !existsSync(file("state-futures.json"))) return;
  const cfg = { ...futuresConfig(c), ...(c.futuresScan === "all" ? { barsPerYear: 365 * 24 } : {}) }, s = load("futures", c); // pemindai memakai lilin 1 jam
  const held = Object.keys(s.positions);
  const scan = c.futuresScan === "all" ? scanner?.result() : null;
  // posisi koin di luar BTC/ETH hanya bisa dijaga dengan harga futures; tanpa harga, jangan menebak
  const px = { ...prices, ...Object.fromEntries(Object.entries(marks).map(([k, m]) => [k, m.price])) };
  // tarif funding nyata bila bisa dibaca; bila tidak, dianggap biaya di kedua arah
  const due = held.length && Math.floor(Date.now() / (8 * 3_600_000)) > (s.lastFunding ?? 0);
  const rates = !due ? {} : held.every((k) => marks[k]) ? Object.fromEntries(held.map((k) => [k, marks[k].funding])) : await fetchFunding(held);
  applyFunding(s, rates, Date.now());
  // dimatikan pemilik: posisi tetap dijaga sampai tertutup, tidak membuka yang baru
  const ctx = makeCtx("futures", cfg, new ShadowBroker(cfg), s);
  ctx.quote = px;
  await closeDelisted(s, ctx);
  if (scan) {
    // masuk hanya pada koin yang harga mark-nya sedang segar
    ctx.signals = (h) => { const r = scanner.decide(h); return { ...r, decisions: r.decisions.filter((d) => marks[d.coin]) }; };
    await run("futures", s, ctx, px, { ...c, universe: "scan" }, c.futures, { data: {}, t: scan.t, tf: c.tf });
  } else {
    // pemindai belum siap atau data futures tidak terjangkau: tidak membuka posisi (tidak diam-diam diganti data lain)
    const all = c.futuresScan === "all";
    await run("futures", s, ctx, px, all ? { ...c, universe: "scan" } : c, c.futures && !all, all ? null : market);
  }
}

/** Order sungguhan di bursa percobaan Binance (uang mainan), untuk menguji alur eksekusi. */
async function testnet(c) {
  testnetNote = "";
  if (!demo) return;
  const cfg = { ...futuresConfig(c), ...(c.futuresScan === "all" ? { barsPerYear: 365 * 24 } : {}) };
  const s = load("testnet", c);
  const broker = new BinanceBroker(demo, await demo.rules());
  if (!(await demo.oneWay())) { testnetNote = "Testnet harus One-way Mode (bukan Hedge Mode)"; return; }
  const marks = await demo.marks();
  const prices = Object.fromEntries(Object.entries(broker.rules).filter(([, r]) => marks[r.symbol]).map(([coin, r]) => [coin, marks[r.symbol].price]));
  const ctx = makeCtx("testnet", cfg, broker, s);
  await syncTestnet(s, broker, ctx.save, ctx.log, Date.now(), cfg);
  if (s.pending) return;
  if (c.futuresScan === "all") {
    const scan = scanner?.result();
    // hanya koin yang juga ada di testnet; ukuran order memakai harga testnet
    ctx.signals = (h) => { const r = scanner.decide(h); return { ...r, decisions: r.decisions.filter((d) => broker.rules[d.coin] && prices[d.coin]) }; };
    await run("testnet", s, ctx, prices, { ...c, universe: "scan" }, !!scan, scan ? { data: {}, t: scan.t, tf: c.tf } : null);
  } else {
    const listed = market && { ...market, data: Object.fromEntries(Object.entries(market.data).filter(([k]) => k === "BTC" || broker.rules[k])) };
    await run("testnet", s, ctx, prices, c, true, listed);
  }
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
  const p = readJson(file("state-paper.json")), research = readJson(file("research.json"));
  const same = p?.tf === c.tf && p?.universe === c.universe, age = same ? Date.now() - p.tfSince : 0;
  gate = liveGate({
    mode: process.env.BOT_MODE, confirm: process.env.BOT_LIVE_CONFIRM, hasKeys: !!client, keyNoWithdraw: process.env.BOT_KEY_NO_WITHDRAW, canTrade,
    opsTested: process.env.BOT_OPS_TESTED, universe: c.universe, maxDrawdown: c.maxDrawdown,
    // syarat dihitung hanya untuk kecepatan dan daftar koin yang sedang dipakai
    paperDays: age / DAY, paperTrades: same ? p.closed - p.closedBase : 0, paperReturn: same ? p.equity / p.equityBase - 1 : 0,
    paperKilled: !!p?.killed, paperMaxDd: same ? p.maxDd ?? 0 : 0, paperDowntime: age ? (p.down ?? 0) / age : 1,
    research: research && Date.now() - research.at < 45 * DAY ? research.engine?.[c.tf] ?? null : null,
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
  try { await refreshMarket(c.tf, c.universe, scan); } catch (e) { error = e.message; }
  if (lastKey !== `${c.tf}:${c.universe}`) { lastKey = `${c.tf}:${c.universe}`; if (minute) jobs_(c); }
  const coins = new Set(["BTC"]);
  for (const f of SPOT) for (const k of Object.keys(readJson(file(f))?.positions ?? {})) coins.add(k);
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
  try { await scanMarket(c, scan); } catch (e) { console.log("Pemindai:", e.message); }
  // tiap akun punya sumber harganya sendiri: gangguan harga spot tidak boleh membuat posisi futures tidak dijaga
  const spotOk = Object.keys(prices).length > 0 || c.emergency;
  if (spotOk) try { await paper(prices, c); } catch (e) { error ||= `latihan: ${e.message}`; }
  if (spotOk || Object.keys(marks).length) try { await futures(prices, c); } catch (e) { error ||= `latihan futures: ${e.message}`; }
  try { await testnet(c); } catch (e) { testnetNote = e.message; console.log("Gagal testnet:", e.message); }
  if (spotOk) try { await live(prices, c); } catch (e) { error ||= `uang asli: ${e.message}`; }
  if (error) console.log("Gagal:", error);
  writeJson(file("status.json"), { at: Date.now(), tf: c.tf, scannedAt: market?.at ?? 0, scanned: market ? Object.keys(market.data).length : 0, mode: existsSync(file("state-live.json")) ? "live" : "paper", running: c.running, emergency: c.emergency, ...info, gate: gate?.checks ?? [], note: liveNote, testnet: demo ? testnetNote || "tersambung" : "", error, reportDay, startedAt, telegram: telegramOn() });
  const res = alerts(alertMemory, { state: readJson(file("state-paper.json")), cfg: toConfig(c), emergency: c.emergency, error });
  alertMemory = res.next;
  writeJson(file("alerts.json"), alertMemory);
  for (const m of res.messages) await notify(m);
  await dailyReport();
}

const futuresLine = () => {
  const f = readJson(file("state-futures.json"));
  return f ? `Saldo latihan futures: ${f.equity.toFixed(2)} USDT (${((f.equity / f.capital - 1) * 100).toFixed(2)}%)${f.killed ? ` BERHENTI: ${f.killed}` : ""}\n` : "";
};
/** Ringkasan harian ke Telegram (bila diatur). */
async function dailyReport() {
  const today = new Date().toISOString().slice(0, 10);
  if (reportDay === today) return;
  const s = readJson(file("state-paper.json"));
  if (!s) return;
  if (reportDay !== null) {
    await notify(`[BOT] Ringkasan ${today}\nSaldo latihan: ${s.equity.toFixed(2)} USDT (${((s.equity / s.capital - 1) * 100).toFixed(2)}% sejak mulai)\nPosisi: ${Object.keys(s.positions).join(", ") || "tidak ada"}\nTransaksi selesai: ${s.closed}\n${futuresLine()}Uang asli: ${gate?.open ? "terbuka" : "terkunci"}${s.killed ? `\nBERHENTI: ${s.killed}` : ""}`);
  }
  reportDay = today;
}

// pekerjaan berat di proses terpisah agar penjagaan posisi tidak tertahan; satu per satu agar memori cukup
let busy = false;
const due = (output, fresh) => {
  let j = null;
  try { j = readJson(file(output)); } catch { /* hitung ulang */ }
  return !j || !fresh(j, (Date.now() - j.at) / DAY);
};
function jobs_(c) {
  if (busy) return;
  const next = [
    ["bot/backtest.mjs", "backtest.json", (j, age) => j.version === 4 && j.tf === c.tf && j.universe === c.universe && age < 7],
    ["bot/lab.mjs", "lab.json", (j, age) => age < (j.done && j.rows.some((r) => !r.error) ? 7 : 1)],
    ["bot/research.mjs", "research.json", (j, age) => age < (j.version === 3 && j.done && Object.keys(j.engine).length === 4 ? 30 : 1)],
  ].find(([, output, fresh]) => due(output, fresh));
  if (!next) return;
  busy = true;
  spawn(process.execPath, ["--max-old-space-size=700", "--import", "./tests/_register.mjs", next[0]], { stdio: "inherit", env: { ...process.env, BOT_TF: c.tf, BOT_UNIVERSE: c.universe } })
    .on("error", (e) => { busy = false; console.log(`${next[0]} gagal:`, e.message); })
    .on("close", () => { busy = false; });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cmd = process.argv[2];
if (cmd === "status") console.log(JSON.stringify(Object.fromEntries(STATES.map((f) => [f.slice(6, -5), readJson(file(f))])), null, 2));
else if (cmd === "reset" || cmd === "reset-live") {
  const name = cmd === "reset" ? "paper" : "live"; // "reset" juga mengulang latihan futures
  const s = readJson(file(`state-${name}.json`));
  if (name === "live" && s && (Object.keys(s.positions).length || s.pending)) console.log("Masih ada posisi atau order uang asli. Tutup dulu (tombol darurat).");
  else { for (const f of [`state-${name}.json`, `ledger-${name}.jsonl`, ...(name === "paper" ? ["state-futures.json", "ledger-futures.jsonl"] : [])]) if (existsSync(file(f))) renameSync(file(f), file(`${f}.${Date.now()}.bak`)); console.log(`Catatan ${name} diulang.`); }
} else if (cmd === "backtest") { process.env.BOT_TF ||= control().tf; process.env.BOT_UNIVERSE ||= control().universe; await import("./backtest.mjs"); }
else if (cmd === "research") await import("./research.mjs");
else if (cmd === "telegram-test") {
  const ok = await notify("[BOT] Tes Telegram AQUANT: notifikasi tersambung");
  console.log(ok ? "Terkirim" : "GAGAL terkirim");
  process.exitCode = ok ? 0 : 1;
} else if (cmd === "telegram-chat-id") {
  const list = await chats();
  console.log(list.length ? list.map(([id, name]) => `chat id ${id}  (${name})`).join("\n") : "Belum ada pesan masuk. Kirim pesan ke bot dulu.");
}
else {
  // hanya satu pekerja: tunggu sampai kunci bebas (setelah crash, kunci lama basi dalam 45 detik)
  for (let told = false; ; ) {
    if (tryLock(LOCK, ID)) {
      await sleep(2000);
      if (owns(LOCK, ID)) break;
    }
    if (!told) { console.log("Menunggu: pekerja lain memegang kunci"); told = true; }
    await sleep(5000);
  }
  console.log("Pekerja aktif memegang kunci");
  const keep = setInterval(() => { if (!refresh(LOCK, ID)) { console.log("Kunci diambil pekerja lain, berhenti"); process.exit(1); } }, 10_000);
  let stopping = false, wake = null;
  for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => { stopping = true; wake?.(); }); // selesaikan putaran dulu
  startedAt = Date.now();
  let previous = null;
  try { previous = readJson(file("status.json")); alertMemory = readJson(file("alerts.json")) ?? {}; } catch { /* mulai baru */ }
  reportDay = previous?.reportDay ?? null;
  const downtime = previous ? Math.round((startedAt - previous.at) / 60_000) : 0;
  const hello = readJson(file("hello.json"));
  // pemberitahuan menyala dibatasi agar restart beruntun tidak membanjiri chat
  if (!hello || startedAt - hello.at > 5 * 60_000) {
    writeJson(file("hello.json"), { at: startedAt });
    await notify(`[BOT] ${previous ? `menyala kembali (terakhir melapor ${downtime} menit lalu), saldo dan posisi dipulihkan` : "menyala pertama kali"}. Mode diminta: ${process.env.BOT_MODE === "live" ? "LIVE (terkunci sampai semua syarat lulus)" : "PAPER"}`);
  }
  for (let minute = 0; !stopping; minute++) {
    const start = Date.now();
    if (!owns(LOCK, ID)) break;
    // bila satu putaran macet, keluar agar Docker menyalakan ulang
    const watchdog = setTimeout(() => { console.log("Bot macet lebih dari 10 menit, menyalakan ulang"); process.exit(1); }, 10 * 60_000);
    try {
      await tick(minute);
      await flush();
      if (minute % 10 === 0 && process.env.BOT_JOBS !== "0") jobs_(control());
    } catch (e) { console.log("Gagal:", e.message); }
    clearTimeout(watchdog);
    if (stopping) break;
    await new Promise((r) => { wake = r; setTimeout(r, Math.max(1000, TICK - (Date.now() - start))); });
  }
  clearInterval(keep);
  release(LOCK, ID);
  console.log("[BOT] berhenti dengan rapi");
  process.exit(0);
}
