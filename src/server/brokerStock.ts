import { rGet, rMget, rSadd, rSetEx, rSmembers } from "./redis";
import type { BrokerRow, Trade } from "@/lib/stocks/brokerFlow";

const TTL = 400 * 86_400;
const DAY = (d: string) => `aqta:bs:day:v1:${d}`;
const DATES = "aqta:bs:dates:v1";
const DONE = (s: string, d: string) => `aqta:bs:done:v1:${s}:${d}`;
const DONES = (s: string) => `aqta:bs:dones:v1:${s}`;

/** Simpan feed broker summary per saham. Baris untuk (tanggal, saham) yang sama diganti, bukan ditambah dua kali. */
export async function saveBrokerStock(rows: BrokerRow[]): Promise<{ dates: number; rows: number }> {
  const byDate = new Map<string, BrokerRow[]>(); for (const r of rows) (byDate.get(r.d) ?? byDate.set(r.d, []).get(r.d)!).push(r);
  for (const [d, rs] of byDate) {
    const old = await rGet(DAY(d)); const prev: BrokerRow[] = old ? (JSON.parse(old) as BrokerRow[]) : [];
    const replace = new Set(rs.map((r) => r.s));
    await rSetEx(DAY(d), JSON.stringify([...prev.filter((r) => !replace.has(r.s)), ...rs]), TTL);
    await rSadd(DATES, d);
  }
  return { dates: byDate.size, rows: rows.length };
}
export async function brokerStockDates(): Promise<string[]> { return (await rSmembers(DATES).catch(() => [] as string[])).sort(); }
export async function loadBrokerStock(maxDays = 120): Promise<BrokerRow[]> {
  const dates = (await brokerStockDates()).slice(-maxDays);
  const raws = await rMget(dates.map(DAY));
  return raws.flatMap((r) => (r ? (JSON.parse(r) as BrokerRow[]) : []));
}
export async function saveDone(stock: string, date: string, trades: Trade[]): Promise<void> {
  await rSetEx(DONE(stock, date), JSON.stringify(trades.slice(0, 20000)), 120 * 86_400); await rSadd(DONES(stock), date);
}
export async function doneDates(stock: string): Promise<string[]> { return (await rSmembers(DONES(stock)).catch(() => [] as string[])).sort(); }
export async function loadDone(stock: string, date: string): Promise<Trade[]> { const r = await rGet(DONE(stock, date)); return r ? (JSON.parse(r) as Trade[]) : []; }
