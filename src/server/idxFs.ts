import { buildQuarterly, sanitizeFs, wantedPeriods, type FsFile } from "@/lib/stocks/idxStatements";
import type { QRow } from "@/lib/stocks/quarterly";
import { loadIdx } from "./idxData";
import { rGet, rMget, rSet, rSetEx } from "./redis";

/** Laporan keuangan resmi IDX yang dibaca browser laptop. Disimpan per emiten, per tanggal akhir periode. */
const key = (code: string) => `aqta:fs:v1:${code}`;
const miss = (code: string, per: string, year: number) => `aqta:fs:miss:v1:${code}:${year}${per}`;

export async function readFiles(code: string): Promise<FsFile[]> {
  const raw = await rGet(key(code)).catch(() => null); if (!raw) return [];
  try { return Object.values(JSON.parse(raw) as Record<string, FsFile>); } catch { return []; }
}

export async function saveFs(x: unknown): Promise<{ ok: boolean; reason?: string }> {
  const f = sanitizeFs(x);
  if (!f) {
    // Pelapor non-rupiah (mis. USD) tidak dikonversi: jangan diminta lagi selama 30 hari.
    const o = x as { code?: unknown; currency?: unknown } | null;
    if (o && typeof o.code === "string" && /^[A-Z]{4}$/.test(o.code) && typeof o.currency === "string" && !/idr|rupiah/i.test(o.currency)) for (const w of wantedPeriods()) await rSetEx(miss(o.code, w.per, w.year), "1", 30 * 86_400).catch(() => undefined);
    return { ok: false, reason: "berkas tidak valid atau bukan rupiah" };
  }
  const cur = await rGet(key(f.code)).catch(() => null); let m: Record<string, FsFile> = {}; try { m = cur ? JSON.parse(cur) : {}; } catch { /* mulai baru */ }
  m[f.end] = f; await rSet(key(f.code), JSON.stringify(m)); return { ok: true };
}
export async function markMissing(items: { code: string; year: number; per: string }[]): Promise<void> {
  for (const i of items.slice(0, 200)) if (/^[A-Z]{4}$/.test(i.code) && /^(tw1|tw2|tw3|audit)$/.test(i.per)) await rSetEx(miss(i.code, i.per, i.year), "1", 7 * 86_400).catch(() => undefined);
}

/** Daftar berkas yang belum ada untuk saham paling likuid, terbaru dulu, dibatasi agar satu malam tidak terlalu berat. */
export async function fsNeed(limit = 60): Promise<{ code: string; year: number; per: string }[]> {
  const rows = (await loadIdx()).value.filter((r) => (r.value ?? 0) > 0).sort((a, b) => (b.value ?? 0) - (a.value ?? 0)).slice(0, 100).map((r) => r.code).filter((c) => /^[A-Z]{4}$/.test(c));
  const want = wantedPeriods(); const have = await rMget(rows.map(key)).catch(() => rows.map(() => null));
  const cand: { code: string; year: number; per: string; end: string }[] = [];
  rows.forEach((code, i) => { let got: Record<string, unknown> = {}; try { got = have[i] ? JSON.parse(have[i] as string) : {}; } catch { /* kosong */ } for (const w of want) if (!(w.end in got)) cand.push({ code, year: w.year, per: w.per, end: w.end }); });
  const flags = await rMget(cand.map((c) => miss(c.code, c.per, c.year))).catch(() => cand.map(() => null));
  return cand.filter((_, i) => !flags[i]).sort((a, b) => b.end.localeCompare(a.end)).slice(0, limit).map(({ code, year, per }) => ({ code, year, per }));
}

/** Baris kuartalan resmi bila cukup (minimal 4 kuartal). */
export async function officialQuarterly(code: string): Promise<{ rows: QRow[]; at: number; source: string } | null> {
  const files = await readFiles(code); if (!files.length) return null;
  const rows = buildQuarterly(files).filter((r) => Object.keys(r.v).length >= 3); if (rows.length < 2) return null;
  return { rows: rows.slice(0, 12), at: Date.now(), source: "IDX resmi (laporan keuangan berkala)" };
}
