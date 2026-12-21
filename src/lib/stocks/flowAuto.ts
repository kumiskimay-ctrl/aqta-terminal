/**
 * Arus asing otomatis dari "Ringkasan Saham" IDX (JSON publik tidak resmi). Murni, tanpa I/O.
 * JSON diubah menjadi tabel lalu dibaca parser unggahan yang sama (parseSummary), jadi aturan kolom dan angka tidak bercabang.
 */
import { parseSummary, type Day, type DayRow } from "./flow";
import type { Cell } from "./sheet";

/** Respons IDX: { data: [ { StockCode, Previous, Close, Volume, Value, Frequency, ForeignBuy, ForeignSell, ... } ] }. */
export function summaryJsonToDay(body: unknown, ymd: string): Day {
  const data = (body as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) throw new Error("format respons Ringkasan Saham tidak dikenali");
  const rows = data.filter((r): r is Record<string, unknown> => !!r && typeof r === "object" && !Array.isArray(r));
  if (!rows.length) throw new Error("kosong");
  const keys = Object.keys(rows[0]);
  const table: Cell[][] = [keys, ...rows.map((r) => keys.map((k): Cell => (typeof r[k] === "number" || typeof r[k] === "string" ? (r[k] as string | number) : null)))];
  return parseSummary(table, `ringkasan-saham-${ymd}.json`);
}

/** Hari bursa sungguhan: cukup banyak saham dan ada transaksi. Hari libur biasanya kosong atau tanpa volume. */
export const isTradingDay = (d: Day): boolean => d.rows.length >= 100 && d.rows.reduce((a, r) => a + r.volume, 0) > 0;

type Packed = [string, number, number, number, number, number, number, number, number, number, number];
export interface PackedDay { date: string; rows: Packed[] }

export const packDay = (d: Day): PackedDay => ({ date: d.date, rows: d.rows.map((r) => [r.code, r.prev, r.close, r.volume, r.value, r.freq, r.fBuy, r.fSell, r.nrVolume, r.nrValue, r.tradable]) });
export const unpackDay = (p: PackedDay): Day => ({
  date: p.date,
  rows: p.rows.map((r): DayRow => ({ code: r[0], prev: r[1], close: r[2], volume: r[3], value: r[4], freq: r[5], fBuy: r[6], fSell: r[7], nrVolume: r[8], nrValue: r[9], tradable: r[10] })),
});

const DAY = 86_400_000;
export const ymdOf = (ms: number) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);
export const compact = (iso: string) => iso.replace(/-/g, "");

/** Tanggal Senin-Jumat (WIB), terbaru dulu, dari `fromMs` mundur `calendarDays` hari. `includeToday` false melewatkan hari ini. */
export function weekdaysBack(fromMs: number, calendarDays: number, includeToday: boolean): string[] {
  const out: string[] = [];
  for (let i = includeToday ? 0 : 1; i <= calendarDays; i++) {
    const ms = fromMs - i * DAY;
    const dow = new Date(ms + 7 * 3600_000).getUTCDay();
    if (dow >= 1 && dow <= 5) out.push(ymdOf(ms));
  }
  return out;
}

/** Ringkasan hari ini baru layak diambil setelah 16.45 WIB. */
export const todayReady = (ms: number): boolean => {
  const d = new Date(ms + 7 * 3600_000);
  return d.getUTCHours() * 60 + d.getUTCMinutes() >= 16 * 60 + 45;
};
