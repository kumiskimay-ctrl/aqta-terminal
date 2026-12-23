/**
 * Arus asing otomatis: Ringkasan Saham IDX per hari bursa disimpan di Redis (sampai 100 hari bursa terakhir).
 * Tanpa LLM, biaya token nol. Terisi dengan tiga cara, semuanya idempoten:
 *  1. cron harian /api/cron/flow (jadwal 17.30 WIB)
 *  2. pengisian mandiri saat halaman dibuka dan data kosong atau tertinggal (tanpa menunggu cron)
 *  3. unggahan manual di halaman tetap berfungsi sebagai tambahan
 * Hari libur dicatat sekali dan tidak diambil ulang. Bila IDX gagal, alasan sebenarnya disimpan dan ditampilkan; tidak ada data karangan.
 */
import { summaryJsonToDay, compact, isTradingDay, packDay, todayReady, weekdaysBack, ymdOf, type PackedDay } from "@/lib/stocks/flowAuto";
import { idxDiag, idxFetch } from "./idxFetch";
import { rGet, rSadd, rSetEx, rSmembers } from "./redis";

const KEY = { day: (d: string) => `aqta:flow:day:v1:${d}`, dates: "aqta:flow:dates:v1", off: "aqta:flow:off:v1", status: "aqta:flow:status:v1", lock: "aqta:flow:lock:v1" };
/** Hari bursa yang disimpan (±5 bulan). Pengisian bertahap otomatis: tiap halaman dibuka / cron menambah sampai target. */
export const TARGET_DAYS = 100;
/** Jendela standar modul lain (sinyal, barang, penilaian); hanya Aliran dana yang memakai seluruh riwayat. */
export const RECENT_DAYS = 25;
const TTL = 220 * 86_400;
const REFERER = "https://www.idx.co.id/id/data-pasar/ringkasan-perdagangan/ringkasan-saham/";

export interface FlowStatus { at: number; ok: boolean; via?: string; error?: string; fetched: number; off: number; stored: number; building: boolean }

type DayResult = { kind: "day"; packed: PackedDay } | { kind: "off" };

async function fetchDay(date: string): Promise<DayResult> {
  const base = process.env.IDX_SUMMARY_URL || "https://www.idx.co.id/primary/TradingSummary/GetStockSummary";
  const res = await idxFetch(`${base}?length=9999&start=0&date=${compact(date)}`, "application/json, text/plain, */*", 20_000, REFERER);
  if (!res.ok) throw new Error(`Ringkasan Saham ${date} menjawab ${res.status}${idxDiag() ? ` [${idxDiag()}]` : ""}`);
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new Error(`Ringkasan Saham ${date} bukan JSON (kemungkinan halaman penghalang Cloudflare)`);
  }
  const data = (body as { data?: unknown })?.data;
  if (Array.isArray(data) && data.length === 0) return { kind: "off" };
  const day = summaryJsonToDay(body, compact(date));
  return isTradingDay(day) ? { kind: "day", packed: packDay(day) } : { kind: "off" };
}

export const listFlowDates = async () => (await rSmembers(KEY.dates).catch(() => [] as string[])).sort().reverse();
export async function readStatus(): Promise<FlowStatus | null> {
  const raw = await rGet(KEY.status).catch(() => null);
  return raw ? (JSON.parse(raw) as FlowStatus) : null;
}

export async function loadFlowDays(max = RECENT_DAYS): Promise<PackedDay[]> {
  const dates = (await listFlowDates()).slice(0, max);
  const raws = await Promise.all(dates.map((d) => rGet(KEY.day(d)).catch(() => null)));
  return raws.filter((r): r is string => !!r).map((r) => JSON.parse(r) as PackedDay).sort((a, b) => a.date.localeCompare(b.date));
}

/** Tanggal yang masih perlu diambil, terbaru dulu. */
export async function missingDates(now = Date.now()): Promise<{ missing: string[]; stored: number }> {
  const stored = new Set(await listFlowDates());
  const off = new Set(await rSmembers(KEY.off).catch(() => [] as string[]));
  off.delete(ymdOf(now)); // hari ini yang kosong sebelum terbit bukan libur
  const want = weekdaysBack(now, 175, todayReady(now));
  const missing: string[] = [];
  let need = TARGET_DAYS - Math.min(stored.size, TARGET_DAYS);
  for (const d of want) {
    if (need <= 0) break;
    if (stored.has(d) || off.has(d)) continue;
    missing.push(d);
    need--;
  }
  return { missing, stored: stored.size };
}

export async function ensureFlow(o: { deadline: number; force?: boolean; now?: number }): Promise<FlowStatus> {
  const now = o.now ?? Date.now();
  const prev = await readStatus();
  // Jeda setelah kegagalan agar IDX tidak dihajar setiap kali halaman dibuka.
  const via = process.env.IDX_RELAY_URL ? "relay" : "langsung";
  // Jika jalur pengambilan berubah (mis. perantara baru dipasang), kegagalan lama tidak relevan dan jeda dilewati.
  if (!o.force && prev && !prev.ok && prev.via === via && now - prev.at < 3 * 60_000) return prev;
  if (!o.force && (await rGet(KEY.lock).catch(() => null))) return prev ?? { at: now, ok: true, fetched: 0, off: 0, stored: 0, building: true };
  await rSetEx(KEY.lock, "1", 55).catch(() => undefined);

  const { missing } = await missingDates(now);
  let fetched = 0, off = 0, firstError: string | undefined;
  const queue = [...missing];
  while (queue.length && Date.now() < o.deadline - 6_000 && !(firstError && fetched === 0 && off === 0)) {
    const batch = queue.splice(0, 3);
    const out = await Promise.allSettled(batch.map((d) => fetchDay(d)));
    for (const [i, r] of out.entries()) {
      const date = batch[i];
      if (r.status === "rejected") {
        firstError ??= r.reason instanceof Error ? r.reason.message : "gagal";
        continue;
      }
      if (r.value.kind === "day") {
        await rSetEx(KEY.day(date), JSON.stringify(r.value.packed), TTL);
        await rSadd(KEY.dates, date);
        fetched++;
      } else if (date !== ymdOf(now) || new Date(now + 7 * 3600_000).getUTCHours() >= 18) {
        // hari ini yang kosong sebelum 18.00 bisa berarti belum terbit; hari lampau yang kosong = libur
        await rSadd(KEY.off, date);
        off++;
      }
    }
  }
  const after = await missingDates(now);
  const status: FlowStatus = { via, at: now, ok: !firstError || fetched > 0 || off > 0, error: firstError, fetched, off, stored: (await listFlowDates()).length, building: after.missing.length > 0 && !(firstError && fetched === 0 && off === 0) };
  await rSetEx(KEY.status, JSON.stringify(status), 7 * 86_400).catch(() => undefined);
  return status;
}

/** Simpan satu hari Ringkasan Saham yang dikirim dari luar (browser admin di idx.co.id). Libur (data kosong) dicatat sekali. */
export async function saveFlowDayFromBody(date: string, body: unknown): Promise<"day" | "off"> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("tanggal tidak valid");
  const data = (body as { data?: unknown })?.data;
  const today = ymdOf(Date.now());
  if (Array.isArray(data) && data.length === 0) { if (date < today) await rSadd(KEY.off, date); return "off"; }
  const day = summaryJsonToDay(body, compact(date));
  if (!isTradingDay(day)) { if (date < today) await rSadd(KEY.off, date); return "off"; }
  await rSetEx(KEY.day(date), JSON.stringify(packDay(day)), TTL);
  await rSadd(KEY.dates, date);
  return "day";
}
