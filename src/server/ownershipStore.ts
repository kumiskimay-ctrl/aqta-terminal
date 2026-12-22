import { gunzipSync, gzipSync } from "node:zlib";
import { rMget, rSadd, rSetEx, rSmembers } from "./redis";
import { parseOwnership, type Holding, type Snapshot } from "@/lib/stocks/ownership";
import { readCsv } from "@/lib/stocks/sheet";

/** Laporan KSEI pemegang ≥1% per tanggal. Dikirim pemilik (INGEST_TOKEN) dari komputernya; dibaca semua pengguna. Disimpan terkompresi agar muat di batas Redis. */
const DAY = (d: string) => `aqta:own1:day:v1:${d}`;
const DATES = "aqta:own1:dates:v1";
const TTL = 800 * 86_400;
const KEEP = 12;

type Packed = [string, string, string, string, string, string, string, number, number, number, number];
const pack = (r: Holding): Packed => [r.c, r.iss, r.inv, r.type, r.lf, r.nat, r.dom, r.sl, r.sc, r.tot, r.pct];
const unpack = (p: Packed): Holding => ({ c: p[0], iss: p[1], inv: p[2], type: p[3] as Holding["type"], lf: p[4] as Holding["lf"], nat: p[5], dom: p[6], sl: p[7], sc: p[8], tot: p[9], pct: p[10] });

export function snapshotFromCsv(csv: string, name = ""): Snapshot {
  return parseOwnership(readCsv(csv), name);
}

export async function saveOwnership(s: Snapshot): Promise<void> {
  const z = gzipSync(JSON.stringify({ date: s.date, rows: s.rows.map(pack) })).toString("base64");
  await rSetEx(DAY(s.date), z, TTL);
  await rSadd(DATES, s.date);
}

export async function ownershipDates(): Promise<string[]> {
  return (await rSmembers(DATES).catch(() => [] as string[])).sort();
}

export async function loadOwnership(max = KEEP): Promise<Snapshot[]> {
  const dates = (await ownershipDates()).slice(-max);
  const raws = await rMget(dates.map(DAY));
  const out: Snapshot[] = [];
  raws.forEach((raw, i) => {
    if (!raw) return;
    try {
      const j = JSON.parse(gunzipSync(Buffer.from(raw, "base64")).toString("utf8")) as { date: string; rows: Packed[] };
      out.push({ date: dates[i], rows: j.rows.map(unpack) });
    } catch { /* abaikan entri rusak */ }
  });
  return out;
}
