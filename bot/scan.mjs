// Pemindai seluruh pasar futures. Berjalan di latar dalam pekerja; hasilnya dipakai akun futures dan halaman bot.
import { pool } from "@/server/quant/data";
import { analyze, correlation, decisionsFrom, ENTRY_SCORE } from "@/server/bot/scanner";
import { readMarket } from "@/server/bot/strategy";
import * as data from "./futures-data.mjs";

const HOUR = 3_600_000;
/** Koin acuan cuaca pasar: BTC bila ada (bisa diganti BOT_MARKET_REF), kalau tidak kontrak paling ramai. */
export function reference(list, volumes) {
  const ok = (c) => list[c] && !list[c].excluded;
  const want = process.env.BOT_MARKET_REF || "BTC";
  return ok(want) ? want : Object.keys(list).filter(ok).sort((a, b) => (volumes[list[b].symbol] ?? 0) - (volumes[list[a].symbol] ?? 0))[0];
}
const MIN_VOLUME = Number(process.env.BOT_MIN_VOLUME) || 20_000_000; // USDT per 24 jam
const REFRESH = 30; // di antara dua lilin, hanya kandidat teratas dan posisi yang disegarkan
const TF_MS = { "1h": HOUR, "4h": 4 * HOUR, "1d": 24 * HOUR };

export function createScanner({ api = data, feed = data.markFeed(), onEvent = () => {} } = {}) {
  let list = {}, listedAt = 0, running = false, result = null, error = "", detailAt = 0, known = null;
  const cache = new Map(); // "SYMBOL:tf" -> bars, diambil ulang hanya sesudah lilin baru tutup
  const bars = async (symbol, tf) => {
    const key = `${symbol}:${tf}`, hit = cache.get(key), step = TF_MS[tf];
    if (hit && step && Date.now() < hit.at(-1).t + 2 * step) return hit;
    const fresh = await api.klines(symbol, tf);
    if (step && fresh.length) cache.set(key, fresh);
    return fresh;
  };

  async function discover() {
    if (Date.now() - listedAt < 10 * 60_000) return;
    const next = await api.contracts();
    const active = new Set(Object.keys(next).filter((c) => !next[c].excluded && next[c].status === "TRADING"));
    if (known) {
      const added = [...active].filter((c) => !known.has(c)), gone = [...known].filter((c) => !active.has(c));
      if (added.length || gone.length) onEvent({ added, gone });
    }
    known = active; list = next; listedAt = Date.now();
  }

  async function scan(cfg, held) {
    await discover();
    const [volumes, marks] = [await api.tickers(), await feed.read()];
    const skipped = {};
    for (const [c, r] of Object.entries(list)) if (r.excluded || r.status !== "TRADING") skipped[c] = r.excluded || `kontrak tidak aktif (${r.status})`;
    const active = Object.keys(list).filter((c) => !skipped[c]);
    const liquid = active.filter((c) => {
      const ok = (volumes[list[c].symbol] ?? 0) >= MIN_VOLUME || held[c];
      if (!ok) skipped[c] = `sepi (volume di bawah ${MIN_VOLUME / 1e6} juta USDT)`;
      return ok;
    });
    // acuan arah pasar (bukan pembatas daftar koin)
    const ref = reference(list, volumes);
    if (!liquid.includes(ref)) liquid.push(ref);
    // posisi di kontrak yang baru dinonaktifkan tetap dipantau sampai ditutup
    const extra = (c) => ({ funding: marks[list[c].symbol]?.funding ?? 0 });
    const frames = {};
    const first = await pool(liquid, 5, async (c) => {
      const s = list[c].symbol;
      frames[c] = { "1h": await bars(s, "1h") };
      if (frames[c]["1h"].length < 60) { skipped[c] = "koin baru, riwayat belum cukup"; return null; }
      frames[c]["4h"] = await bars(s, "4h");
      frames[c]["1d"] = await bars(s, "1d");
      return analyze(c, frames[c], extra(c), cfg, volumes[s] ?? 0);
    });
    const rows = new Map();
    first.forEach((r, i) => {
      if (r.status === "fulfilled" && r.value) rows.set(liquid[i], r.value);
      else if (r.status === "rejected") skipped[liquid[i]] = "data gagal diambil";
      else skipped[liquid[i]] ??= "data rusak";
    });
    const btc = frames[ref]?.["1h"];
    if (!btc || btc.length < 130) throw new Error(`data acuan pasar ${ref} tidak tersedia`);
    const failed = first.filter((r) => r.status === "rejected").length;
    if (failed > liquid.length * 0.3) throw new Error(`data ${failed} dari ${liquid.length} koin gagal diambil, pindaian tidak dipakai`);
    const t = btc.at(-1).t;
    if (Date.now() - (t + HOUR) > 2 * HOUR) throw new Error("data futures basi");
    // lilin yang tertinggal (perdagangan berhenti) tidak dinilai
    for (const [c] of rows) if (frames[c]["1h"].at(-1).t !== t && !held[c]) { rows.delete(c); skipped[c] = "data tertinggal"; }
    if (skipped[ref] && !held[ref]) rows.delete(ref); // acuan saja, tidak boleh dibeli
    await detail(cfg, [...rows.keys()], rows, frames, marks, volumes); // seluruh koin layak dianalisis lengkap
    return { t, at: Date.now(), market: readMarket(btc), ref, rows, frames, skipped, total: Object.keys(list).length, active: active.length, volumes, marks };
  }

  /** 5m, 15m, minat terbuka, dan buku order. Tanpa analisis lengkap tidak boleh masuk. */
  async function detail(cfg, targets, rows, frames, marks, volumes) {
    const res = await pool(targets, 4, async (c) => {
      const s = list[c].symbol;
      const [m5, m15, oi, depth] = await Promise.all([api.klines(s, "5m"), api.klines(s, "15m"), api.oiChange(s).catch(() => undefined), api.book(s)]);
      const o = analyze(c, { ...frames[c], "5m": m5, "15m": m15 }, { funding: marks[s]?.funding ?? 0, oiChange: oi, ...depth }, cfg, volumes[s] ?? 0);
      if (o) rows.set(c, o);
    });
    res.forEach((r, i) => {
      const o = rows.get(targets[i]);
      if (r.status === "rejected" && o) rows.set(targets[i], { ...o, side: null, why: "data 5m, 15m, atau buku order gagal" });
    });
    detailAt = Date.now();
  }
  const candidates = (held, rows) => [...new Set([...[...rows.values()].sort((a, b) => b.rank - a.rank).slice(0, REFRESH).map((o) => o.coin), ...Object.keys(held).filter((c) => rows.has(c))])];

  return {
    feed,
    rules: () => list,
    /** mulai pindai bila ada lilin baru; tidak menahan penjagaan posisi */
    refresh(cfg, held, force = false) {
      if (running) return Promise.resolve();
      const due = force || !result || Date.now() >= result.t + 2 * HOUR + 10_000 || Date.now() - result.at > 15 * 60_000;
      const stale = result && Date.now() - detailAt > 5 * 60_000;
      if (!due && !stale) return Promise.resolve();
      running = true;
      return (due ? scan(cfg, held).then((r) => { result = r; }) : discover().then(async () => detail(cfg, candidates(held, result.rows), result.rows, result.frames, await feed.read(), result.volumes)))
        .then(() => { error = ""; })
        .catch((e) => { error = e.message; console.log("Pemindai:", e.message); })
        .finally(() => { running = false; });
    },
    /** hasil yang masih layak dipakai memutuskan (lilin terakhir yang tutup) */
    result: () => (result && Date.now() - (result.t + HOUR) < 2 * HOUR && Date.now() - result.at < 30 * 60_000 ? result : null),
    decide(held) {
      const r = this.result();
      if (!r) return null;
      const list_ = [...r.rows.values()], corr = {};
      for (const o of list_.filter((o) => o.side)) for (const h of Object.keys(held)) {
        const v = r.frames[h] && correlation(r.frames[o.coin]["1h"], r.frames[h]["1h"]);
        if (typeof v === "number") (corr[o.coin] ??= {})[h] = v;
      }
      return { market: r.market, decisions: decisionsFrom(list_, r.market, held, corr) };
    },
    /** isi scan.json untuk halaman: SEMUA kontrak, yang layak maupun tidak */
    report() {
      const r = result;
      const all = r ? Object.keys(list).map((coin) => {
        const o = r.rows.get(coin), symbol = list[coin].symbol;
        const base = { coin, price: o?.price ?? r.marks[symbol]?.price ?? 0, funding: r.marks[symbol]?.funding ?? 0, volume24h: r.volumes[symbol] ?? 0 };
        if (!o) return { ...base, side: null, why: r.skipped[coin] ?? "belum dianalisis" };
        const { atr: _a, liq: _l, vol: _v, ...rest } = o;
        return { ...base, ...rest, ...(r.skipped[coin] ? { side: null, why: r.skipped[coin] } : {}) };
      }) : [];
      // layak dulu, lalu yang dianalisis, lalu sisanya menurut volume
      all.sort((a, b) => Number(!!b.side) - Number(!!a.side) || (b.rank ?? -1) - (a.rank ?? -1) || b.volume24h - a.volume24h);
      return { at: r?.at ?? 0, t: r?.t ?? 0, error, source: feed.source(), total: r?.total ?? 0, active: r?.active ?? 0, analyzed: r?.rows.size ?? 0, eligible: all.filter((x) => x.side).length, reference: r?.ref ?? "", rows: all };
    },
    busy: () => running,
  };
}
