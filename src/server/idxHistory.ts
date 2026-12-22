import type { IdxRow } from "@/app/api/idx/route";
import { rGet, rMget, rSadd, rSetEx, rSmembers } from "./redis";
import { wibDate } from "./ai/config";

/**
 * Riwayat penutupan IDX di Redis: satu snapshot ringkas per hari bursa (kode, harga, perubahan, nilai, mcap, sektor).
 * Dipakai AI untuk konteks historis. Hanya data yang benar-benar tersimpan yang dipakai; tidak ada yang diisi ulang.
 */
const KEY = (d: string) => `aqta:idx:close:v1:${d}`;
const DATES = "aqta:idx:dates:v1";
const TTL = 400 * 86_400;

export interface CloseSnap {
  date: string;
  at: number;
  fp: string;
  rows: [string, number | null, number | null, number | null, number | null, string | null][];
}

/** Format lama: 60 saham pertama saja. Dipertahankan hanya untuk membandingkan dengan snapshot lama. */
export const fingerprintV1 = (rows: IdxRow[]): string => rows.slice(0, 60).map((r) => `${r.code}:${r.price}:${r.ch}`).join("|");

/** Sidik jari seluruh universe (urut kode, FNV-1a 53-bit): berubah bila harga satu emiten mana pun berubah, jadi libur bursa dan hari bursa terbedakan dengan benar. */
export function fingerprint(rows: IdxRow[]): string {
  let h1 = 0x811c9dc5 | 0, h2 = 0x1b873593 | 0;
  const str = [...rows].sort((a, b) => a.code.localeCompare(b.code)).map((r) => `${r.code}:${r.price}:${r.ch}`).join("|");
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x85ebca6b) ^ (h2 >>> 13);
  }
  return `v2:${rows.length}:${(h1 >>> 0).toString(16)}${(h2 >>> 0).toString(16)}`;
}

export const isWeekdayWib = (ms: number): boolean => {
  const d = new Date(ms + 7 * 3600_000).getUTCDay();
  return d >= 1 && d <= 5;
};
export const minutesWib = (ms: number): number => {
  const d = new Date(ms + 7 * 3600_000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};

export async function listDates(): Promise<string[]> {
  return (await rSmembers(DATES)).sort().reverse();
}
export async function getClose(date: string): Promise<CloseSnap | null> {
  const raw = await rGet(KEY(date));
  return raw ? (JSON.parse(raw) as CloseSnap) : null;
}
export async function latestClose(): Promise<CloseSnap | null> {
  const d = (await listDates())[0];
  return d ? getClose(d) : null;
}

export type SaveResult = { status: "saved"; date: string; rows: number } | { status: "skipped"; reason: string };

/** Simpan snapshot penutupan hari ini bila hari bursa dan data berubah dari snapshot sebelumnya. */
export async function saveClose(rows: IdxRow[], at: number, o: { ignoreHours?: boolean } = {}): Promise<SaveResult> {
  if (rows.length < 100) return { status: "skipped", reason: `data terlalu sedikit (${rows.length} emiten); tidak disimpan` };
  if (!isWeekdayWib(at)) return { status: "skipped", reason: "akhir pekan (bukan hari bursa)" };
  if (!o.ignoreHours && minutesWib(at) < 16 * 60 + 15) return { status: "skipped", reason: "belum lewat penutupan bursa (16.15 WIB)" };
  const date = wibDate(at);
  const fp = fingerprint(rows);
  const prev = await latestClose();
  const same = prev && (prev.fp.startsWith("v2:") ? prev.fp === fp : prev.fp === fingerprintV1(rows));
  if (prev && prev.date !== date && same) return { status: "skipped", reason: `data sama dengan penutupan ${prev.date}; kemungkinan libur bursa atau data belum diperbarui sumber` };
  const snap: CloseSnap = { date, at, fp, rows: rows.map((r) => [r.code, r.price, r.ch, r.value, r.mcap, r.sector]) };
  const json = JSON.stringify(snap);
  if (json.length > 900_000) return { status: "skipped", reason: "snapshot melebihi batas ukuran penyimpanan" };
  await rSetEx(KEY(date), json, TTL);
  await rSadd(DATES, date);
  return { status: "saved", date, rows: rows.length };
}

/** Riwayat harga satu saham dari snapshot yang tersimpan (terbaru lebih dulu). */
export async function priceHistory(code: string, days = 10): Promise<{ date: string; price: number | null; ch: number | null }[]> {
  const dates = (await listDates()).slice(0, days);
  const raws = await rMget(dates.map(KEY));
  const out: { date: string; price: number | null; ch: number | null }[] = [];
  raws.forEach((raw, i) => {
    if (!raw) return;
    const s = JSON.parse(raw) as CloseSnap;
    const row = s.rows.find((r) => r[0] === code);
    if (row) out.push({ date: dates[i], price: row[1], ch: row[2] });
  });
  return out;
}
