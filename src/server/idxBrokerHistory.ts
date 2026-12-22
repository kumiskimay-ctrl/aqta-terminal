import type { BrokerRow, IdxIngest } from "./idxIngest";
import { rMget, rSadd, rSetEx, rSmembers } from "./redis";

/** Riwayat total transaksi per broker per hari bursa. Terisi otomatis dari setiap kiriman harian kolektor. */
const KEY = { day: (d: string) => `aqta:brk:day:v1:${d}`, dates: "aqta:brk:dates:v1" };
const TTL = 200 * 86_400;
export type BrokerDay = { date: string; b: [string, string, number, number, number][] }; // id, nama, nilai, volume, frekuensi

export async function saveBrokerDay(d: Pick<IdxIngest, "date" | "brokers">): Promise<boolean> {
  const rows = d.brokers.filter((b: BrokerRow) => b.value > 0);
  if (rows.length < 10) return false; // hari libur atau data tidak lengkap
  const day: BrokerDay = { date: d.date, b: rows.map((b) => [b.id, b.name, b.value, b.volume, b.freq]) };
  await rSetEx(KEY.day(d.date), JSON.stringify(day), TTL);
  await rSadd(KEY.dates, d.date);
  return true;
}

export async function loadBrokerDays(max = 40): Promise<BrokerDay[]> {
  const dates = (await rSmembers(KEY.dates).catch(() => [] as string[])).sort().slice(-max);
  if (!dates.length) return [];
  const raws = await rMget(dates.map(KEY.day));
  return raws.filter((r): r is string => !!r).map((r) => JSON.parse(r) as BrokerDay).sort((a, b) => a.date.localeCompare(b.date));
}

export async function brokerDates(): Promise<string[]> {
  return (await rSmembers(KEY.dates).catch(() => [] as string[])).sort();
}
