import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { DEFAULT_CONFIG as C, sanitizeControl } from "@/server/bot/config";
import { decide } from "@/server/bot/strategy";
import { applyFill, initialState, markAll, recordEquity, sizeOrder, track, trail, trigger, useTimeframe } from "@/server/bot/portfolio";
import { renderPage } from "@/server/bot/view";
import { closeAll, closePosition, decideCycle, guard, PaperBroker, rebalance } from "@/server/bot/engine";
import { align, benchmarks, FAMILIES, judgeRow, testFamily, testRotation } from "@/server/bot/research";
import { replay } from "@/server/bot/report";
import { CONFIRM, liveGate } from "@/server/bot/gate";
import { TokoBroker, TokoClient } from "@/server/bot/tokocrypto";
import { syncLive } from "@/server/bot/sync";
import { rng } from "@/server/quant/math";
import { alerts, watch } from "@/server/bot/ops";
import { isPublic } from "@/lib/publicPaths";
import { refresh, release, STALE, tryLock } from "../bot/lock.mjs";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";

const DAY = 86_400_000;
const series = (f, n = 200, tb = 0.53) => Array.from({ length: n }, (_, i) => { const c = f(i), o = i ? f(i - 1) : c; return { t: (i + 1) * DAY, o, h: Math.max(o, c) * 1.01, l: Math.min(o, c) * 0.99, c, v: 1e6, tb: 1e6 * tb }; });
const up = series((i) => 100 * 1.004 ** i), down = series((i) => 100 * 0.996 ** i, 200, 0.47);
const T = up.at(-1).t;
const flat = (p) => ({ o: p, h: p, l: p, c: p });
const paper = (cfg = C) => { const s = initialState(cfg.capital, 0), fills = []; return { s, fills, ctx: { cfg, broker: new PaperBroker(cfg), save() {}, log: (f) => fills.push(f) } }; };

test("keputusan: beli saat tren naik; saat turun menunggu; short hanya bila diizinkan", () => {
  assert.equal(decide({ BTC: up }, T, C, {}).decisions[0].action, "LONG");
  assert.equal(decide({ BTC: down }, T, C, {}).decisions[0].action, "WAIT");
  assert.equal(decide({ BTC: down }, T, { ...C, allowShort: true }, {}).decisions[0].action, "SHORT");
  assert.equal(decide({ BTC: down }, T, C, { BTC: 1 }).decisions[0].action, "EXIT");
  assert.equal(decide({ BTC: up }, T, C, { BTC: 1 }).decisions[0].action, "HOLD");
});

test("ukuran: rugi di stop ≤ 1% modal, satu koin ≤ 25%, kas tidak minus; bar sama tidak diulang", async () => {
  const { s, fills, ctx } = paper();
  await decideCycle(s, ctx, { BTC: up, ETH: up, SOL: up }, T, true);
  assert.equal(fills.length, 2); // yang terlemah di peringkat tidak dibeli
  for (const p of Object.values(s.positions)) {
    assert.ok(p.qty * (p.entry - p.stop) <= C.capital * C.riskPerTrade * 1.01);
    assert.ok(p.qty * p.entry <= C.capital * C.maxPosition * 1.01);
    assert.ok(p.stop < p.entry && p.target > p.entry);
  }
  assert.ok(s.cash >= 0);
  assert.equal(await decideCycle(s, ctx, { BTC: up }, T, true), null);
  assert.equal(fills.length, 2);
});

test("jaga posisi: ambil separuh, stop naik ke modal, lalu stop; lompatan harga diisi lebih buruk", async () => {
  const { s, fills, ctx } = paper();
  await decideCycle(s, ctx, { BTC: up }, T, true);
  const p = s.positions.BTC, qty = p.qty;
  await guard(s, ctx, { BTC: flat(p.target * 1.001) }, T + 1);
  assert.equal(fills.at(-1).reason, "ambil untung separuh");
  assert.ok(Math.abs(s.positions.BTC.qty - qty / 2) < 1e-9 && s.positions.BTC.stop >= s.positions.BTC.entry);
  const gap = s.positions.BTC.stop * 0.9;
  await guard(s, ctx, { BTC: flat(gap) }, T + 2);
  assert.ok(fills.at(-1).price <= gap);
  assert.deepEqual(s.positions, {});
});

test("trailing stop tidak pernah turun; stop didahulukan dari target", () => {
  const p = { qty: 1, entry: 100, stop: 90, target: 120, high: 100, partial: false };
  trail(p, 130, 4, C); const s1 = p.stop; trail(p, 110, 4, C);
  assert.ok(s1 > 90 && p.stop === s1);
  assert.equal(trigger({ ...p, stop: 95 }, 100, 125, 90).kind, "stop");
});

test("rem: rugi harian menahan posisi baru; drawdown menutup semua dan tetap mati", async () => {
  const a = paper();
  Object.assign(a.s, { cash: 960, equity: 960, dayStart: 1000, dayKey: "x" });
  await decideCycle(a.s, a.ctx, { BTC: up }, T, true);
  assert.equal(a.fills.length, 0);
  const b = paper();
  await decideCycle(b.s, b.ctx, { BTC: up }, T, true);
  b.s.peak = b.s.equity * 1.3;
  await guard(b.s, b.ctx, { BTC: flat(up.at(-1).c) }, T + 1);
  assert.ok(b.s.killed);
  assert.deepEqual(b.s.positions, {});
  await closeAll(b.s, b.ctx, T, "x");
});

test("uji data lama: jalan dan tidak mengintip masa depan", async () => {
  const g = rng(5).gauss;
  let px = 100;
  const walk = Array.from({ length: 420 }, () => (px *= Math.exp(0.002 + 0.03 * g())));
  const data = series((i) => walk[i], 420);
  const a = await replay({ BTC: data.slice(0, 300) });
  const changed = data.map((b, i) => (i < 300 ? b : { ...b, o: 1, h: 2, l: 0.5, c: 1 }));
  const b = await replay({ BTC: changed });
  assert.deepEqual(b.equity.slice(0, a.equity.length), a.equity);
});

test("kunci uang asli: tertutup bila satu syarat saja gagal", () => {
  const research = { mean: 0.0005, sd: 0.01, checks: [{ id: "cost2x", label: "uji", ok: true }] };
  const ok = { mode: "live", confirm: CONFIRM, hasKeys: true, keyNoWithdraw: "1", opsTested: "1", canTrade: true, universe: "majors", paperDays: 100, paperTrades: 40, paperReturn: 0.05, paperKilled: false, paperMaxDd: 0.08, maxDrawdown: 0.15, paperDowntime: 0.01, research };
  assert.equal(liveGate(ok).open, true);
  for (const bad of [{ mode: "paper" }, { confirm: "" }, { hasKeys: false }, { keyNoWithdraw: "" }, { canTrade: false }, { paperDays: 10 }, { paperTrades: 3 }, { paperReturn: -0.01 }, { paperKilled: true }, { research: null }, { research: { ...research, checks: [{ id: "x", label: "x", ok: false }] } }, { opsTested: "" }, { universe: "all" }, { paperMaxDd: 0.2 }, { paperDowntime: 0.2 }, { research: { ...research, mean: 0.01, sd: 0.001 } }])
    assert.equal(liveGate({ ...ok, ...bad }).open, false);
});

test("pengaturan dari halaman dibatasi", () => {
  const c = sanitizeControl({ capital: 1e12, riskPerTrade: 0.9, maxDrawdown: "abc", dailyLossLimit: -1 });
  assert.equal(c.riskPerTrade, 0.01);
  assert.equal(c.capital, 1_000_000);
  assert.equal(c.maxDrawdown, 0.15);
  assert.equal(c.dailyLossLimit, 0.03);
});

/* ---------- bursa tiruan ---------- */
function exchange({ price = 100 } = {}) {
  const x = { price, bal: { USDT: 1000, BTC: 0 }, orders: {}, calls: [], placed: 0, mode: "ok" };
  x.http = async (url, init) => {
    const u = new URL(url), q = new URLSearchParams(init.method === "GET" ? u.search : init.body);
    x.calls.push(u.pathname);
    const reply = (data, status = 200, code = 0) => ({ status, json: async () => ({ code, msg: "x", data }) });
    const signed = q.get("signature");
    if (signed) { const body = [...q].filter(([k]) => k !== "signature"); assert.equal(signed, createHmac("sha256", "rahasia").update(new URLSearchParams(body).toString()).digest("hex")); }
    if (u.pathname.endsWith("account/spot")) return reply({ canTrade: 1, accountAssets: Object.entries(x.bal).map(([asset, v]) => ({ asset, free: String(v), locked: "0" })) });
    if (u.pathname.endsWith("orders/detail")) {
      const o = x.orders[q.get("clientId")];
      return o && x.mode !== "gelap" ? reply(o) : reply(null, 200, 1);
    }
    if (u.pathname.endsWith("orders/cancel")) { const o = x.orders[q.get("clientId")]; if (o?.status === 0) o.status = 3; return reply({}); }
    if (u.pathname.endsWith("/orders")) {
      if (x.mode === "tolak") return reply(null, 200, 3210);
      if (x.mode === "gelap") throw new Error("putus");
      x.placed++;
      const side = q.get("side"), type = q.get("type");
      let o = { status: 0, executedQty: "0", executedQuoteQty: "0", orderId: x.placed };
      if (type === "2") {
        const qty = side === "0" ? Number(q.get("quoteOrderQty")) / x.price : Number(q.get("quantity"));
        const sign = side === "0" ? 1 : -1;
        x.bal.BTC += sign * qty; x.bal.USDT -= sign * qty * x.price;
        o = { ...o, status: 2, executedQty: String(qty), executedQuoteQty: String(qty * x.price) };
      } else o.stopQty = Number(q.get("quantity"));
      x.orders[q.get("clientId")] = o;
      if (x.mode === "putus-setelah-terima") throw new Error("timeout");
      return reply({ orderId: x.placed });
    }
    throw new Error("rute tak dikenal " + u.pathname);
  };
  const rules = { BTC: { symbol: "BTC_USDT", stepSize: 0.00001, minQty: 0.00001, tickSize: 0.01, minNotional: 10 } };
  x.broker = new TokoBroker(new TokoClient("kunci", "rahasia", x.http, "https://bursa.uji"), rules, 0.0025, 0);
  return x;
}
const order = (qty = 2) => ({ coin: "BTC", side: "buy", qty, price: 100, reason: "uji", opens: true, atr: 4 });
const liveCtx = (x, s) => ({ cfg: C, broker: x.broker, save() {}, log() {} });
const buy = async (x, s) => { const f = await x.broker.execute(s, order(), 1, () => {}); if (f) { applyFill(s, f); s.pending = null; s.positions.BTC.stop = 90; s.positions.BTC.target = 150; await x.broker.protect(s, "BTC", () => {}); } return f; };

test("asli: beli, pasang stop di bursa, jual membatalkan stop dulu; tidak ada jalur tarik dana", async () => {
  const x = exchange(), s = initialState(1000, 0);
  await buy(x, s);
  assert.equal(x.placed, 2);
  assert.ok(s.positions.BTC.stopOrder);
  await closePosition(s, liveCtx(x, s), "BTC", 100, 2, "keluar");
  assert.deepEqual(s.positions, {});
  assert.ok(x.bal.BTC < 1e-6);
  assert.ok(x.calls.findIndex((c) => c.endsWith("cancel")) > 0);
  assert.ok(!x.calls.some((c) => c.includes("withdraw")));
});

test("asli: koneksi putus setelah order diterima tidak mengirim dua kali", async () => {
  const x = exchange(), s = initialState(1000, 0);
  x.mode = "putus-setelah-terima";
  const f = await x.broker.execute(s, order(), 1, () => {});
  assert.equal(x.placed, 1);
  assert.ok(Math.abs(f.qty - 2) < 1e-9);
});

test("asli: order ditolak tidak mengubah apa pun; status gelap menghentikan bot tanpa kirim ulang", async () => {
  const a = exchange(), s = initialState(1000, 0);
  a.mode = "tolak";
  assert.equal(await a.broker.execute(s, order(), 1, () => {}), null);
  assert.equal(s.pending, null);
  assert.equal(s.killed, null);
  const b = exchange(), t = initialState(1000, 0);
  b.mode = "gelap";
  assert.equal(await b.broker.execute(t, order(), 1, () => {}), null);
  assert.ok(t.pending && t.killed.includes("periksa bursa"));
  await assert.rejects(() => b.broker.execute(t, order(), 2, () => {}));
});

test("asli: proses mati setelah kirim, dipulihkan dari catatan tanpa order baru", async () => {
  const x = exchange(), s = initialState(1000, 0), disk = [];
  await x.broker.execute(s, order(), 1, () => disk.push(structuredClone(s)));
  const restored = disk.at(-1), fills = [];
  assert.ok(restored.pending);
  await syncLive(restored, x.broker, () => {}, (f) => fills.push(f), Date.now(), C);
  assert.equal(x.placed, 2); // 1 beli + 1 stop pengaman, tanpa beli ulang
  assert.equal(fills.length, 1);
  assert.ok(!restored.pending);
  const p = restored.positions.BTC;
  assert.ok(p.stop > 0 && p.stop < p.entry && p.target > p.entry && p.stopOrder);
});

test("asli: pasang stop putus di tengah jalan tidak membuat stop ganda", async () => {
  const x = exchange(), s = initialState(1000, 0);
  await buy(x, s);
  delete s.positions.BTC.stopOrder;
  x.mode = "putus-setelah-terima";
  await x.broker.protect(s, "BTC", () => {});
  assert.ok(s.positions.BTC.stopOrder);
  const before = x.placed;
  await x.broker.protect(s, "BTC", () => {});
  assert.equal(x.placed, before);
});

test("asli: stop yang jalan di bursa tercatat; saldo hilang menghentikan bot", async () => {
  const x = exchange(), s = initialState(1000, 0), fills = [];
  await buy(x, s);
  const o = x.orders[s.positions.BTC.stopOrder.clientId];
  Object.assign(o, { status: 2, executedQty: String(o.stopQty), executedQuoteQty: String(o.stopQty * 90) });
  x.bal.BTC = 0;
  await syncLive(s, x.broker, () => {}, (f) => fills.push(f), Date.now(), C);
  assert.equal(fills[0].reason, "stop di bursa");
  assert.deepEqual(s.positions, {});
  assert.equal(s.killed, null);
  const y = exchange(), u = initialState(1000, 0);
  await buy(y, u);
  y.bal.BTC = 0.1;
  await syncLive(u, y.broker, () => {}, () => {}, Date.now(), C);
  assert.ok(u.killed.includes("saldo"));
});

test("riwayat saldo: satu titik per jam", () => {
  const s = initialState(1000, 0), H = 3_600_000;
  for (const [t, e] of [[H + 1, 1001], [H + 2, 1002], [2 * H, 1003]]) { s.equity = e; recordEquity(s, t); }
  assert.deepEqual(s.curve, [[0, 1000], [H + 2, 1002], [2 * H, 1003]]);
});

test("dasbor: kendali dan sinyal hanya untuk admin; halaman kosong tidak galat", () => {
  const status = JSON.stringify({ at: 1000, scanned: 30, market: null, gate: [], note: "", error: "", decisions: [{ coin: "ZZZ", action: "LONG", why: "uji" }] });
  const base = { tab: "ringkasan", control: sanitizeControl({}), state: initialState(1000, 0), live: null, fills: [], status, test: null, lab: null, liveRaw: null, now: 2000 };
  const admin = renderPage({ ...base, admin: true }), user = renderPage({ ...base, admin: false });
  for (const text of ["Pindai sekarang", "Darurat: tutup semua", "ZZZ", "tab=atur"]) {
    assert.ok(admin.includes(text), text);
    assert.ok(!user.includes(text), text);
  }
  assert.ok(!renderPage({ ...base, admin: false, tab: "atur" }).includes('name="capital"'));
  assert.ok(renderPage({ ...base, admin: false, state: null, status: null }).includes("Bot belum melapor"));
});

test("kecepatan: bawaan 1 jam; ganti kecepatan mengulang hitungan latihan", () => {
  assert.equal(sanitizeControl({}).tf, "1h");
  assert.equal(sanitizeControl({ tf: "15m" }).tf, "15m");
  assert.equal(sanitizeControl({ tf: "toString" }).tf, "1h");
  const s = initialState(1000, 0);
  Object.assign(s, { closed: 7, equity: 1100, lastT: 99 });
  useTimeframe(s, "1h", 500);
  assert.deepEqual([s.tfSince, s.closedBase, s.equityBase, s.lastT], [500, 7, 1100, 0]);
  s.lastT = 600;
  useTimeframe(s, "1h", 900);
  assert.deepEqual([s.tfSince, s.lastT], [500, 600]);
});

test("lilin 1 jam: tiap lilin diputuskan, tanpa batas jumlah transaksi; tidak mengintip", async () => {
  const H = 3_600_000, g = rng(9).gauss;
  let px = 100;
  const data = Array.from({ length: 900 }, (_, i) => { const o = px; px *= Math.exp(0.002 + 0.012 * g()); return { t: (i + 1) * H, o, h: Math.max(o, px) * 1.004, l: Math.min(o, px) * 0.996, c: px, v: 1e6, tb: 5.3e5 }; });
  const a = await replay({ BTC: data.slice(0, 600) });
  const b = await replay({ BTC: data.map((x, i) => (i < 600 ? x : { ...x, o: 1, h: 2, l: 0.5, c: 1 })) });
  assert.ok(a.trades > 0 && a.fees > 0);
  assert.equal(a.days, 20);
  // titik terakhir `a` di tengah hari, jadi dibandingkan sampai hari penuh sebelumnya
  assert.deepEqual(b.equity.slice(0, a.equity.length - 1), a.equity.slice(0, -1));
});

test("uji data lama: order diisi pada harga buka lilin berikutnya; biaya dobel dan terlambat tidak lebih murah", async () => {
  const data = series((i) => 100 * 1.004 ** i, 320);
  const base = await replay({ BTC: data }), dear = await replay({ BTC: data }, undefined, { stress: 2 }), late = await replay({ BTC: data }, undefined, { delay: 1 });
  assert.ok(base.trades > 0 && dear.fees > base.fees);
  assert.equal(late.daily.length, base.daily.length);
});

test("risiko: porsi membengkak dirapikan; likuiditas membatasi ukuran; transaksi dihitung sekali per posisi", async () => {
  const { s, fills, ctx } = paper();
  s.positions.BTC = { qty: 2, entry: 100, stop: 1, target: 0, high: 100, mark: 100, partial: true, openedAt: 0 };
  s.cash = 800;
  await rebalance(s, ctx, 1);
  assert.equal(fills.length, 0);
  s.positions.BTC.mark = 250; markAll(s);
  await rebalance(s, ctx, 2);
  assert.equal(fills.at(-1).reason, "rapikan porsi");
  assert.ok(s.positions.BTC.qty * 250 <= s.equity * C.maxPosition * 1.01);
  assert.equal(s.closed, 0);
  await closeAll(s, ctx, 3, "x");
  assert.equal(s.closed, 1);
  const d = { coin: "ETH", action: "LONG", why: "uji", rank: 0, atr: 4, price: 100, liq: 2000 };
  const o = sizeOrder(initialState(1000, 0), C, d, { regime: "naik", pStress: 0, scale: 1 });
  assert.ok(o.qty * o.price <= 20 + 1e-9);
});

test("latihan: waktu mati dan penurunan tercatat; ganti daftar koin mengulang hitungan", () => {
  const s = initialState(1000, 0);
  useTimeframe(s, "1h", 1000, "majors");
  track(s, 61_000); track(s, 3_661_000);
  assert.equal(s.down, 3_600_000);
  s.equity = 900; track(s, 3_662_000);
  assert.ok(Math.abs(s.maxDd - 0.1) < 1e-9);
  useTimeframe(s, "1h", 4_000_000, "all");
  assert.deepEqual([s.down, s.maxDd, s.tfSince], [0, 0, 4_000_000]);
});

test("riset: sinyal tidak mengintip; semua keluarga jalan; strategi acak tidak diloloskan", () => {
  const g = rng(21).gauss;
  const walk = (seed) => { let px = 100 + seed; return Array.from({ length: 900 }, (_, i) => { const o = px; px *= Math.exp(0.03 * g()); return { t: (i + 1) * 86_400_000, o, h: Math.max(o, px) * 1.01, l: Math.min(o, px) * 0.99, c: px, v: 1e6, tb: 1e6 * (0.47 + 0.06 * Math.abs(Math.sin(i))) }; }); };
  const pair = align(walk(1), walk(2));
  const cut = { t: pair.t.slice(0, 700), btc: pair.btc.slice(0, 700), eth: pair.eth.slice(0, 700) };
  for (const f of FAMILIES) for (const v of f.variants) {
    const full = v.targets(pair, 1), part = v.targets(cut, 1);
    part.forEach((tg, k) => tg && assert.deepEqual(full[k].slice(0, 700), tg, `${f.name} ${v.id}`));
  }
  const trials = [], pending = FAMILIES.map((f) => testFamily(f, "1d", pair, 1, () => {}, trials)).filter(Boolean);
  assert.equal(pending.length, FAMILIES.length);
  assert.ok(pending.every((p) => !judgeRow(p, trials).passed));
  assert.ok(benchmarks("1d", pair, pending).cash.ret === 0);
});

test("riset: rotasi memakai koin yang kemudian dihapus bursa, dan menandai bila riwayatnya tidak ada", () => {
  const g = rng(31).gauss;
  const walk = (n) => { let px = 50; return Array.from({ length: n }, (_, i) => { const o = px; px *= Math.exp(0.002 + 0.04 * g()); return { t: (i + 1) * 86_400_000, o, h: Math.max(o, px), l: Math.min(o, px), c: px, v: 1e6, tb: 5e5 }; }); };
  const alive = Object.fromEntries(["BTC", "AA", "BB", "CC", "DD", "EE"].map((k) => [k, walk(700)]));
  assert.ok(testRotation(alive, () => {}, []).note.startsWith("BIAS"));
  const withDead = { ...alive, ...Object.fromEntries(["F1", "F2", "F3", "F4", "F5"].map((k) => [k, walk(450)])) };
  assert.ok(testRotation(withDead, () => {}, []).note.includes("5 di antaranya"));
});

test("kunci satu pekerja: yang kedua menunggu; kunci basi diambil alih; pemilik lama berhenti", () => {
  const dir = mkdtempSync(`${tmpdir()}/lock-`), f = `${dir}/worker.lock`;
  assert.equal(tryLock(f, "a", 1000), true);
  assert.equal(tryLock(f, "b", 2000), false);
  assert.equal(refresh(f, "a", 30_000), true);
  assert.equal(tryLock(f, "b", 40_000), false);
  assert.equal(tryLock(f, "b", 30_000 + STALE + 1), true);
  assert.equal(refresh(f, "a"), false);
  release(f, "a"); // bukan pemilik: tidak menghapus
  assert.equal(tryLock(f, "c", 30_000 + STALE + 2), false);
  release(f, "b");
  assert.equal(tryLock(f, "c", 30_000 + STALE + 3), true);
  rmSync(dir, { recursive: true });
});

test("peringatan: risiko dan galat sekali saja, lalu kabar pulih; offline dan online", () => {
  const s = { ...initialState(1000, 0), equity: 960, dayStart: 1000, dayKey: "d1", maxDd: 0.11, tfSince: 5 };
  const input = { state: s, cfg: C, emergency: false, error: "" };
  const a = alerts({}, input);
  assert.equal(a.messages.length, 2);
  assert.equal(alerts(a.next, input).messages.length, 0);
  let m = a.next, sent = [];
  for (const error of ["x", "x", "x", "x", ""]) { const r = alerts(m, { ...input, error }); m = r.next; sent.push(...r.messages); }
  assert.deepEqual(sent.map((t) => t.slice(0, 7)), ["[ERROR]", "[BOT] P"]);
  let w = {}, out = [];
  for (const [beat, now] of [[0, 60_000], [0, 400_000], [0, 460_000], [500_000, 520_000]]) { const r = watch(w, beat, now, 0); w = r.next; out.push(r.message?.slice(0, 8) ?? null); }
  assert.deepEqual(out, [null, "[OFFLINE", null, "[ONLINE]"]);
  assert.ok(isPublic("/api/bot/health") && !isPublic("/api/bot"));
});

test("dasbor: ONLINE/OFFLINE dari detak; log keputusan hanya admin", () => {
  const status = JSON.stringify({ at: 1000, startedAt: 500, market: null, gate: [], note: "", error: "", decisions: [] });
  const journal = JSON.stringify({ at: 1000, mode: "paper", decisions: [{ coin: "QQQ", action: "WAIT", why: "uji" }] });
  const base = { tab: "riwayat", control: sanitizeControl({}), state: initialState(1000, 0), live: null, fills: [], status, test: null, lab: null, liveRaw: null, journal };
  assert.ok(renderPage({ ...base, admin: true, now: 2000 }).includes(">ONLINE<"));
  assert.ok(renderPage({ ...base, admin: true, now: 2000 }).includes("QQQ"));
  assert.ok(!renderPage({ ...base, admin: false, now: 2000 }).includes("QQQ"));
  assert.ok(renderPage({ ...base, admin: true, now: 900_000 }).includes(">OFFLINE<"));
});
