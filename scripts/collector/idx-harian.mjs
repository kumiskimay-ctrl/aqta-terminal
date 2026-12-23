#!/usr/bin/env node
// Tugas harian IDX tanpa AI (gratis): A) ringkasan saham + broker + arus asing, B) pemilik >5% (KSEI),
// C) laporan keuangan per emiten. Dijalankan di KOMPUTER SENDIRI (koneksi rumah) dengan Chromium sungguhan,
// lalu hasilnya dikirim ke /api/cron/ingest-idx. Tidak melewati verifikasi bot: bila Cloudflare menantang, berhenti (kode 3).
//
// Pasang sekali:  npm i playwright && npx playwright install chromium
// Jalankan:       APP_URL=https://aquant-labs.vercel.app CRON_SECRET=... node scripts/collector/idx-harian.mjs [A|B|C ...]
// Tanpa argumen = A, B, C. Tambah HEADFUL=1 bila ingin melihat jendela browser.
// Jadwal (hari kerja setelah bursa tutup, jam WIB): cron `40 18 * * 1-5` atau Task Scheduler Windows.

import { chromium } from "playwright";

const APP = (process.env.APP_URL || "https://aquant-labs.vercel.app").replace(/\/$/, "");
const SECRET = process.env.CRON_SECRET || "";
if (!SECRET) { console.error("Set CRON_SECRET (jangan ditulis di dalam berkas)."); process.exit(2); }
const cfg = { T: `Bearer ${SECRET}`, U: `${APP}/api/cron/ingest-idx` };
const steps = (process.argv.slice(2).length ? process.argv.slice(2) : ["A", "B", "C"]).map((s) => s.toUpperCase());
const IDX = "https://www.idx.co.id";
const PAGES = {
  A: `${IDX}/id/data-pasar/ringkasan-perdagangan/ringkasan-saham/`,
  B: `${IDX}/id/perusahaan-tercatat/data-kepemilikan-saham/`,
  C: `${IDX}/id/perusahaan-tercatat/laporan-keuangan-dan-tahunan/`,
};

// ---------- kode yang berjalan di dalam halaman idx.co.id ----------
async function stepA({ T, U }) {
  const out = {}; const now = Date.now() + 7 * 3600e3; const days = [];
  for (let i = 0; i <= 8 && days.length < 4; i++) { const d = new Date(now - i * 864e5); const w = d.getUTCDay(); if (w === 0 || w === 6) continue; days.push(d.toISOString().slice(0, 10)); }
  const post = async (b) => (await fetch(U, { method: "POST", headers: { "content-type": "application/json", authorization: T }, body: JSON.stringify(b) })).text();
  let latest = null;
  for (const date of days) {
    try {
      const r = await fetch(`/primary/TradingSummary/GetStockSummary?length=9999&start=0&date=${date.replaceAll("-", "")}`, { headers: { accept: "application/json" } });
      if (!r.ok) { out[date] = "idx " + r.status; continue; }
      const data = (await r.json()).data || [];
      out[date] = data.length + " " + (await post({ flowDay: { date, data } })).slice(0, 50);
      if (data.length && !latest) latest = { date, stocks: data };
    } catch (e) { out[date] = "err " + e.message; }
  }
  if (latest) {
    const r = await fetch(`/primary/TradingSummary/GetBrokerSummary?length=9999&start=0&date=${latest.date.replaceAll("-", "")}`, { headers: { accept: "application/json" } });
    const b = r.ok ? (await r.json()).data || [] : [];
    out.ingest = await post({ date: latest.date, brokers: b.map((x) => ({ id: String(x.IDFirm || "").toUpperCase(), name: x.FirmName, value: x.Value, volume: x.Volume, freq: x.Frequency })), foreign: latest.stocks.map((x) => ({ code: String(x.StockCode || "").toUpperCase(), buy: x.ForeignBuy, sell: x.ForeignSell, value: x.Value, volume: x.Volume, close: x.Close })) });
  }
  return out;
}

async function stepB({ T, U }) {
  const links = [...document.querySelectorAll("a[href]")].map((a) => a.href).filter((h) => /peng-\d{4}-\d{2}-\d{2}-\d+-lima-persen\.xlsx/i.test(h));
  if (!links.length) throw new Error("tautan lima-persen tidak ditemukan");
  const key = (h) => h.match(/peng-(\d{4}-\d{2}-\d{2})/)[1]; links.sort((a, b) => key(b).localeCompare(key(a)));
  const url = links[0], date = key(url);
  const buf = new Uint8Array(await (await fetch(url)).arrayBuffer()); const dv = new DataView(buf.buffer); let e = buf.length - 22; while (e > 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  let off = dv.getUint32(e + 16, true); const n = dv.getUint16(e + 10, true); const files = {};
  for (let k = 0; k < n; k++) { const m = dv.getUint16(off + 10, true), cs = dv.getUint32(off + 20, true), nl = dv.getUint16(off + 28, true), xl = dv.getUint16(off + 30, true), cl = dv.getUint16(off + 32, true), lo = dv.getUint32(off + 42, true); const name = new TextDecoder().decode(buf.slice(off + 46, off + 46 + nl)); const ln = dv.getUint16(lo + 26, true), lx = dv.getUint16(lo + 28, true), ds = lo + 30 + ln + lx; files[name] = { m, data: buf.slice(ds, ds + cs) }; off += 46 + nl + xl + cl; }
  const read = async (f) => { const x = files[f]; if (!x) return ""; if (x.m === 0) return new TextDecoder().decode(x.data); return await new Response(new Blob([x.data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text(); };
  const ss = await read("xl/sharedStrings.xml"); const strs = []; for (const mm of ss.matchAll(/<si>([\s\S]*?)<\/si>/g)) strs.push([...mm[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'"));
  const sh = await read("xl/worksheets/sheet1.xml"); const col = (ref) => { let c = 0; for (const ch of ref.replace(/\d/g, "")) c = c * 26 + ch.charCodeAt(0) - 64; return c - 1; };
  const rows = []; for (const rm of sh.matchAll(/<row [^>]*>([\s\S]*?)<\/row>/g)) { const r = []; for (const cm of rm[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) { const ref = /r="([A-Z]+\d+)"/.exec(cm[1])[1], t = /t="(\w+)"/.exec(cm[1])?.[1], v = /<v>([\s\S]*?)<\/v>/.exec(cm[2] || "")?.[1]; if (v == null) continue; r[col(ref)] = t === "s" ? strs[+v] : t === "str" ? v : +v; } rows.push(r); }
  const hi = rows.findIndex((r) => r.some((c) => typeof c === "string" && /^Kode Efek$/i.test(c.trim()))); if (hi < 0) throw new Error("header Kode Efek tidak ditemukan");
  const num = (x) => { const v = typeof x === "number" ? x : parseFloat(String(x ?? "").replace(/,/g, "")); return isFinite(v) ? v : 0; };
  const agg = new Map(); let inv = "";
  for (const r of rows.slice(hi + 1)) { const code = String(r[1] ?? "").trim().toUpperCase(); if (r[4]) inv = String(r[4]).trim(); if (!/^[A-Z]{4}$/.test(code) || !inv) continue; const k = code + "|" + inv; const a = agg.get(k) || { c: code, i: inv, s: "", d: "", sh: 0, pct: 0, psh: 0, ppct: 0 }; a.s = r[10] === "L" || r[10] === "A" ? r[10] : a.s; a.d = String(r[9] ?? a.d ?? "").slice(0, 40); a.psh = Math.max(a.psh, num(r[12])); a.ppct = Math.max(a.ppct, num(r[13])); a.sh = Math.max(a.sh, num(r[15])); a.pct = Math.max(a.pct, num(r[16])); agg.set(k, a); }
  const out = [...agg.values()];
  const p = await fetch(U, { method: "POST", headers: { "content-type": "application/json", authorization: T }, body: JSON.stringify({ owners: { date, rows: out } }) });
  return { date, rows: out.length, status: p.status, reply: (await p.text()).slice(0, 100) };
}

// Langkah C: definisi fungsi di halaman (sama persis dengan tugas terjadwal), lalu dijalankan berulang dari Node.
const DEFINE_C = () => {
  window.listFS = async (code, year, per) => { const j = await (await fetch(`/primary/ListedCompany/GetFinancialReport?indexFrom=1&pageSize=12&year=${year}&reportType=rdf&EmitenType=s&periode=${per}&kodeEmiten=${code}&SortColumn=KodeEmiten&SortOrder=asc`)).json(); const a = (j.Results[0]?.Attachments || []).find((x) => /^FinancialStatement-.*\.xlsx$/i.test(x.File_Name)); return a ? a.File_Path : null; };
  window.extractFS = async (buf8) => {
    const dv = new DataView(buf8.buffer, buf8.byteOffset, buf8.byteLength); let e = buf8.length - 22; while (e > 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    let off = dv.getUint32(e + 16, true); const n = dv.getUint16(e + 10, true); const F = {};
    for (let k = 0; k < n; k++) { const m = dv.getUint16(off + 10, true), cs = dv.getUint32(off + 20, true), nl = dv.getUint16(off + 28, true), xl = dv.getUint16(off + 30, true), cl = dv.getUint16(off + 32, true), lo = dv.getUint32(off + 42, true); const name = new TextDecoder().decode(buf8.slice(off + 46, off + 46 + nl)); const ds = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true); F[name] = { m, d: buf8.slice(ds, ds + cs) }; off += 46 + nl + xl + cl; }
    const rd = async (f) => { const x = F[f]; if (!x) return ""; if (x.m === 0) return new TextDecoder().decode(x.d); return await new Response(new Blob([x.d]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text(); };
    const un = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
    const ss = await rd("xl/sharedStrings.xml"); const S = []; for (const m of ss.matchAll(/<si>([\s\S]*?)<\/si>/g)) S.push(un([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("")));
    const wb = await rd("xl/workbook.xml"), rl = await rd("xl/_rels/workbook.xml.rels"); const rid = {}; for (const m of rl.matchAll(/<Relationship [^>]*?Id="([^"]+)"[^>]*?Target="([^"]+)"/g)) rid[m[1]] = m[2]; for (const m of rl.matchAll(/<Relationship [^>]*?Target="([^"]+)"[^>]*?Id="([^"]+)"/g)) rid[m[2]] = m[1];
    const sheets = []; for (const m of wb.matchAll(/<sheet [^>]*?name="([^"]+)"[^>]*?r:id="([^"]+)"/g)) sheets.push([m[1], "xl/" + rid[m[2]].replace(/^\/?(xl\/)?/, "")]);
    const readSheet = async (path) => { const x = await rd(path), rows = []; for (const rm of x.matchAll(/<row [^>]*?r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) { const r = {}; for (const cm of rm[2].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) { const v = /<v>([\s\S]*?)<\/v>/.exec(cm[3] || ""); if (!v) continue; const t = /t="(\w+)"/.exec(cm[2])?.[1]; r[cm[1]] = t === "s" ? S[+v[1]] : t === "str" ? un(v[1]) : +v[1]; } if (Object.keys(r).length) rows.push(r); } return rows; };
    const info = await readSheet(sheets.find((s) => /^1000000/.test(s[0]))[1]); const gi = (re) => info.find((r) => typeof r.C === "string" && re.test(r.C))?.B;
    const unitTxt = String(gi(/level of rounding/i) ?? ""), cur = String(gi(/presentation currency/i) ?? "");
    const unit = /million/i.test(unitTxt) ? 1e6 : /thousand/i.test(unitTxt) ? 1e3 : /billion/i.test(unitTxt) ? 1e9 : /full|penuh|one/i.test(unitTxt) ? 1 : null;
    const meta = { code: String(gi(/^Entity code$/i) ?? ""), start: String(gi(/Current period start date/i) ?? ""), end: String(gi(/Current period end date/i) ?? ""), pend: String(gi(/Prior period end date/i) ?? ""), yeprev: String(gi(/Prior year end date/i) ?? ""), currency: cur, unit, industry: String(gi(/^Subsector$/i) ?? "") };
    const kinds = { bs: /^\[\d+\w*\]\s*Statement of financial position/i, is: /^\[\d+\w*\]\s*Statement of profit or loss and other comprehensive income/i, cf: /^\[\d+\w*\]\s*Statement of cash flows/i };
    const best = {};
    for (const [nm, path] of sheets) { if (/PY$|^hidden$|^Token$|^Context$|^InlineXBRL$/.test(nm) || !/^\d+/.test(nm)) continue; const rows = await readSheet(path); const t = String(rows[0]?.A ?? ""); for (const k in kinds) if (kinds[k].test(t)) { const filled = rows.filter((r) => typeof r.B === "number" && r.B !== 0).length; if (!best[k] || filled > best[k].filled) best[k] = { filled, rows, nm }; } }
    const PAT = {
      is: { rev: [/^(total )?(revenues?|net revenues?|sales and revenues?|net sales|sales)$/i, /^revenues? from contracts? with customers$/i], gp: [/^gross profit( \(loss\))?$/i], op: [/^(total )?profit( \(loss\))? from operations?$/i, /^operating profit( \(loss\))?$/i, /^profit \(loss\) from operating activities$/i], ni: [/^profit \(loss\) attributable to parent entity$/i, /^total profit \(loss\)$/i, /^profit \(loss\)$/i] },
      bs: { assets: [/^total assets$/i], liab: [/^total liabilities$/i], equity: [/^total equity$/i], cash: [/^cash and cash equivalents$/i, /^cash$/i] },
      cf: { cfo: [/^net cash flows received from \(used in\) operating activities$/i, /^total net cash flows? (received from|from|provided by) \(?used in\)? operating activities$/i], capex: [/^payments? for (the )?(acquisition|purchase) of (property,? (plant )?and equipment|fixed assets)/i, /^acquisition of (property,? (plant )?and equipment|fixed assets)/i, /^purchase of (property,? (plant )?and equipment|fixed assets)/i] },
    };
    const out = { is: { cur: {}, pri: {} }, bs: { cur: {}, pri: {} }, cf: { cur: {}, pri: {} } }; const found = {};
    for (const k in PAT) { const b = best[k]; if (!b) continue; for (const key in PAT[k]) for (const re of PAT[k][key]) { const r = b.rows.find((x) => typeof x.D === "string" && re.test(x.D.trim()) && typeof x.B === "number"); if (r) { out[k].cur[key] = r.B * (unit ?? NaN); if (typeof r.C === "number") out[k].pri[key] = r.C * (unit ?? NaN); found[k + "." + key] = r.D.slice(0, 50); break; } } }
    if (best.bs && !/bank/i.test(meta.industry)) { const D = /^(short[- ]term (bank )?loans|current maturities of (long[- ]term )?(bank )?loans|current maturities of (bank loans|bonds payable|finance lease liabilities|lease liabilities)|long[- ]term (bank )?loans|long[- ]term bonds payable|bonds payable|finance lease liabilit(y|ies)|lease liabilit(y|ies)|long[- ]term (finance )?lease liabilit(y|ies)|current maturities of long[- ]term debt|notes payable)$/i; const sum = (c) => best.bs.rows.filter((x) => typeof x.D === "string" && D.test(x.D.trim()) && typeof x[c] === "number").reduce((a, x) => a + x[c], 0); const dc = sum("B"), dp = sum("C"); if (dc > 0) out.bs.cur.debt = dc * (unit ?? NaN); if (dp > 0) out.bs.pri.debt = dp * (unit ?? NaN); }
    return { meta, ...out, found, sheets: Object.fromEntries(Object.entries(best).map(([k, v]) => [k, v.nm])) };
  };
  window.runFS = async (n, { T, U }) => {
    const post = async (b) => (await fetch(U, { method: "POST", headers: { "content-type": "application/json", authorization: T }, body: JSON.stringify(b) })).json();
    const need = (await post({ fsNeed: n })).todo || []; const ok = [], miss = [], err = [];
    for (const it of need) { try { const p = await window.listFS(it.code, it.year, it.per); if (!p) { miss.push(it); continue; } const x = await window.extractFS(new Uint8Array(await (await fetch(p)).arrayBuffer())); const r = await post({ fsFile: { ...x.meta, is: x.is, cf: x.cf, bs: x.bs } }); if (r.ok) ok.push(it.code + it.per); else err.push(it.code + it.per + ":" + r.reason); } catch (e) { err.push(it.code + it.per + ":" + e.message); miss.push(it); } }
    if (miss.length) await post({ fsMissing: miss });
    return { need: need.length, ok: ok.length, miss: miss.length, err: err.slice(0, 6) };
  };
};

// ---------- pengendali di Node ----------
const browser = await chromium.launch({ headless: !process.env.HEADFUL });
const ctx = await browser.newContext({ locale: "id-ID", timezoneId: "Asia/Jakarta" });
const page = await ctx.newPage();
const report = {}; let blocked = false;

async function open(url) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(4000);
  const txt = (await page.title()) + " " + (await page.locator("body").innerText().catch(() => "")).slice(0, 400);
  if (/Just a moment|Performing security verification|Verify you are human|Checking your browser/i.test(txt)) { blocked = true; throw new Error("Cloudflare menantang koneksi ini; berhenti (tidak melewati verifikasi)."); }
}

try {
  if (steps.includes("A")) { await open(PAGES.A); report.A = await page.evaluate(stepA, cfg); }
  if (steps.includes("B")) { await open(PAGES.B); report.B = await page.evaluate(stepB, cfg); }
  if (steps.includes("C")) {
    await open(PAGES.C); await page.evaluate(DEFINE_C);
    const tot = { need: 0, ok: 0, miss: 0, err: 0 };
    for (let i = 0; i < 12; i++) {
      const rs = await page.evaluate(async ({ cfg }) => { const t = Date.now(); const rs = []; while (Date.now() - t < 30000) { const r = await window.runFS(15, cfg); rs.push(r); if (r.need < 3) break; } return rs; }, { cfg });
      for (const x of rs) { tot.ok += x.ok; tot.miss += x.miss; tot.err += x.err.length; }
      if (rs[rs.length - 1].need === 0) break;
    }
    report.C = tot;
  }
} catch (e) { report.error = e.message; }
await browser.close();
console.log(JSON.stringify(report, null, 2));
process.exit(blocked ? 3 : report.error ? 1 : 0);
