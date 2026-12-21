/**
 * Arus asing dan aktivitas tak biasa dari "Ringkasan Saham" resmi IDX (diunduh pengguna).
 * Murni dan deterministik. Data harian penutupan; bukan data broker per saham.
 */
import { parseNumber } from "./promises";
import type { Cell } from "./sheet";

export interface DayRow {
  code: string;
  prev: number;
  close: number;
  volume: number;
  value: number;
  freq: number;
  fBuy: number;
  fSell: number;
  nrVolume: number;
  nrValue: number;
  tradable: number;
}
export interface Day { date: string; rows: DayRow[] }

const ALIAS: Record<keyof DayRow, string[]> = {
  code: ["kodesaham", "stockcode", "kode"],
  prev: ["sebelumnya", "previous"],
  close: ["penutupan", "close"],
  volume: ["volume"],
  value: ["nilai", "value"],
  freq: ["frekuensi", "frequency"],
  fBuy: ["foreignbuy"],
  fSell: ["foreignsell"],
  nrVolume: ["nonregularvolume"],
  nrValue: ["nonregularvalue"],
  tradable: ["tradebleshares", "tradeableshares", "tradableshares"],
};
const REQUIRED: (keyof DayRow)[] = ["code", "prev", "close", "volume", "value", "freq", "fBuy", "fSell"];
const norm = (s: Cell) => String(s ?? "").toLowerCase().replace(/[^a-z]/g, "");

const num = (c: Cell): number => {
  if (typeof c === "number") return c;
  const s = String(c ?? "").trim();
  if (!s || s === "-") return 0;
  // unduhan bisa memakai pemisah ribuan koma atau titik
  const n = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? Number(s.replace(/,/g, "")) : s.startsWith("-") ? -parseNumber(s.slice(1)) : parseNumber(s);
  return Number.isFinite(n) ? n : 0;
};

const MONTHS = ["jan", "feb", "mar", "apr", "mei|may", "jun", "jul", "agu|aug", "sep", "okt|oct", "nov", "des|dec"];
export function parseDate(c: Cell): string | null {
  if (typeof c === "number") return c > 36_000 && c < 80_000 ? new Date(Math.round((c - 25_569) * 86_400_000)).toISOString().slice(0, 10) : null;
  const s = String(c ?? "").trim();
  const iso = s.match(/(20\d{2})-?(\d{2})-?(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const id = s.match(/(\d{1,2})[\s-]+([A-Za-z]{3,})[\s-]+(20\d{2})/);
  const m = id ? MONTHS.findIndex((x) => new RegExp(`^(${x})`, "i").test(id[2])) : -1;
  return id && m >= 0 ? `${id[3]}-${String(m + 1).padStart(2, "0")}-${id[1].padStart(2, "0")}` : null;
}

/** Tanggal diambil dari nama berkas (…-YYYYMMDD), lalu dari kolom tanggal perdagangan terakhir yang terbaru. */
export function parseSummary(table: Cell[][], fileName: string): Day {
  const h = table.slice(0, 15).findIndex((r) => r.some((c) => ALIAS.code.includes(norm(c))));
  if (h < 0) throw new Error("Kolom “Kode Saham” tidak ditemukan. Pakai unduhan Ringkasan Saham dari IDX.");
  const head = table[h].map(norm);
  const at = Object.fromEntries(Object.entries(ALIAS).map(([k, names]) => [k, head.findIndex((x) => names.includes(x))])) as Record<keyof DayRow, number>;
  const missing = REQUIRED.filter((k) => at[k] < 0);
  if (missing.length) throw new Error(`Kolom tidak ditemukan: ${missing.map((k) => ALIAS[k][0]).join(", ")}. Centang semua kolom sebelum mengunduh.`);
  const dateCol = head.findIndex((x) => x === "tanggalperdaganganterakhir" || x === "lasttradingdate");
  const rows: DayRow[] = [];
  let latest: string | null = null;
  for (const r of table.slice(h + 1)) {
    const code = String(r[at.code] ?? "").trim().toUpperCase();
    if (!/^[A-Z]{4}(-[A-Z])?$/.test(code)) continue;
    const g = (k: keyof DayRow) => (at[k] < 0 ? 0 : num(r[at[k]]));
    rows.push({ code, prev: g("prev"), close: g("close"), volume: g("volume"), value: g("value"), freq: g("freq"), fBuy: g("fBuy"), fSell: g("fSell"), nrVolume: g("nrVolume"), nrValue: g("nrValue"), tradable: g("tradable") });
    const d = dateCol < 0 ? null : parseDate(r[dateCol]);
    if (d && (!latest || d > latest)) latest = d;
  }
  if (!rows.length) throw new Error("Tidak ada baris saham di berkas ini.");
  const named = fileName.match(/(20\d{2})(\d{2})(\d{2})/);
  const date = named ? `${named[1]}-${named[2]}-${named[3]}` : latest;
  if (!date) throw new Error("Tanggal tidak terbaca. Beri nama berkas seperti Ringkasan Saham-20261218.xlsx.");
  return { date, rows };
}

export const RULES = { flow: 0.05, move: 0.03, bigTrade: 2, spike: 3, crossing: 0.3, history: 5 };
export type Signal = "Akumulasi diam-diam" | "Asing borong" | "Jual saat harga naik" | "Asing keluar" | "Transaksi membesar" | "Volume meledak" | "Crossing besar";

export interface FlowStat {
  code: string;
  days: number;
  close: number;
  /** perubahan harga majemuk dalam jendela (dari penutupan/sebelumnya harian, sehingga aman dari aksi korporasi) */
  change: number;
  /** taksiran Rupiah: lembar neto asing × harga rata-rata harian */
  netValue: number;
  /** lembar neto asing / total volume jendela */
  netRatio: number;
  participation: number;
  /** lembar neto asing / saham tradable */
  ofTradable: number | null;
  /** hari beruntun neto beli (+) atau jual (−) sampai hari terakhir */
  streak: number;
  avgValue: number;
  /** nilai rata-rata per transaksi hari terakhir ÷ rata-rata sebelumnya; null bila riwayat kurang */
  bigTrade: number | null;
  spike: number | null;
  crossing: number;
  signals: Signal[];
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const vwap = (r: DayRow) => (r.volume > 0 ? r.value / r.volume : r.close);

export function flowStats(days: Day[], window: number): FlowStat[] {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const maps = sorted.map((d) => new Map(d.rows.map((r) => [r.code, r])));
  const last = sorted[sorted.length - 1];
  if (!last) return [];
  return last.rows.map((now) => {
    const all = maps.map((m) => m.get(now.code)).filter((r): r is DayRow => !!r);
    const win = maps.slice(-window).map((m) => m.get(now.code)).filter((r): r is DayRow => !!r);
    const total = sum(win.map((r) => r.volume + r.nrVolume));
    const net = sum(win.map((r) => r.fBuy - r.fSell));
    const change = win.reduce((a, r) => (r.prev > 0 && r.close > 0 ? a * (r.close / r.prev) : a), 1) - 1;
    const netRatio = total > 0 ? net / total : 0;

    let streak = 0;
    for (let i = all.length - 1; i >= 0; i--) {
      const s = Math.sign(all[i].fBuy - all[i].fSell);
      if (!s || (streak && s !== Math.sign(streak))) break;
      streak += s;
    }
    const before = all.slice(-21, -1).filter((r) => r.freq > 0 && r.volume > 0);
    const enough = before.length >= RULES.history;
    const bigTrade = enough && now.freq > 0 ? now.value / now.freq / (sum(before.map((r) => r.value / r.freq)) / before.length) : null;
    const spike = enough ? now.volume / (sum(before.map((r) => r.volume)) / before.length) : null;
    const nr = sum(win.map((r) => r.nrValue));
    const gross = sum(win.map((r) => r.value)) + nr;
    const crossing = gross > 0 ? nr / gross : 0;

    const signals: Signal[] = [];
    if (netRatio >= RULES.flow) signals.push(Math.abs(change) <= RULES.move ? "Akumulasi diam-diam" : "Asing borong");
    if (netRatio <= -RULES.flow && change > RULES.move) signals.push("Jual saat harga naik");
    if (netRatio <= -RULES.flow && change < -RULES.move) signals.push("Asing keluar");
    if (bigTrade != null && bigTrade >= RULES.bigTrade) signals.push("Transaksi membesar");
    if (spike != null && spike >= RULES.spike) signals.push("Volume meledak");
    if (crossing >= RULES.crossing) signals.push("Crossing besar");

    return {
      code: now.code,
      days: win.length,
      close: now.close,
      change,
      netValue: sum(win.map((r) => (r.fBuy - r.fSell) * vwap(r))),
      netRatio,
      participation: total > 0 ? sum(win.map((r) => r.fBuy + r.fSell)) / (2 * total) : 0,
      ofTradable: now.tradable > 0 ? net / now.tradable : null,
      streak,
      avgValue: win.length ? gross / win.length : 0,
      bigTrade,
      spike,
      crossing,
      signals,
    };
  });
}

/** Taksiran neto asing seluruh pasar per hari (Rp). */
export const marketFlow = (days: Day[]) =>
  [...days].sort((a, b) => a.date.localeCompare(b.date)).map((d) => ({ date: d.date, net: sum(d.rows.map((r) => (r.fBuy - r.fSell) * vwap(r))) }));
