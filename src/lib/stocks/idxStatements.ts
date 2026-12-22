/**
 * Laporan keuangan RESMI IDX (berkas FinancialStatement-*.xlsx per emiten, dibaca di browser laptop pengguna).
 * Laba rugi dan arus kas di berkas bersifat kumulatif (3, 6, 9, 12 bulan); kuartal = selisih kumulatif berurutan.
 * Neraca adalah posisi pada tanggal tertentu. Murni dan deterministik.
 */
import type { LineId, QRow } from "./quarterly";

export interface FsFile {
  code: string; end: string; pend: string; yeprev: string; currency: string; industry: string;
  is: { cur: Partial<Record<"rev" | "gp" | "op" | "ni", number>>; pri: Partial<Record<"rev" | "gp" | "op" | "ni", number>> };
  cf: { cur: Partial<Record<"cfo" | "capex", number>>; pri: Partial<Record<"cfo" | "capex", number>> };
  bs: { cur: Partial<Record<"assets" | "liab" | "equity" | "cash" | "debt", number>>; pri: Partial<Record<"assets" | "liab" | "equity" | "cash" | "debt", number>> };
}
const FLOW: LineId[] = ["rev", "gp", "op", "ni", "cfo", "capex"];
const STOCK: LineId[] = ["assets", "liab", "equity", "cash", "debt"];
const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const okNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && Math.abs(x) < 1e19;

/** Hanya angka yang lolos pemeriksaan bentuk; selain itu dibuang. Mata uang selain rupiah ditolak (tidak dikonversi). */
export function sanitizeFs(x: unknown): FsFile | null {
  const o = x as Record<string, unknown> | null; if (!o || typeof o.code !== "string" || !/^[A-Z]{4}$/.test(o.code)) return null;
  if (!isDate(o.end) || !isDate(o.pend) || !isDate(o.yeprev)) return null;
  if (!/idr|rupiah/i.test(String(o.currency ?? ""))) return null;
  const pick = (v: unknown, keys: string[]) => { const r: Record<string, number> = {}; for (const k of keys) { const n = (v as Record<string, unknown> | null)?.[k]; if (okNum(n)) r[k] = n; } return r; };
  const sec = (k: string, keys: string[]) => { const s = o[k] as { cur?: unknown; pri?: unknown } | undefined; return { cur: pick(s?.cur, keys), pri: pick(s?.pri, keys) }; };
  return { code: o.code, end: o.end as string, pend: o.pend as string, yeprev: o.yeprev as string, currency: "IDR", industry: String(o.industry ?? "").slice(0, 60), is: sec("is", ["rev", "gp", "op", "ni"]), cf: sec("cf", ["cfo", "capex"]), bs: sec("bs", ["assets", "liab", "equity", "cash", "debt"]) } as FsFile;
}

/** Kunci periode yang dicari: empat tanggal akhir kuartal terbaru yang laporannya sudah wajar terbit (batas 45 hari setelah akhir kuartal). */
export function wantedPeriods(now = Date.now(), n = 4): { end: string; year: number; per: "tw1" | "tw2" | "tw3" | "audit" }[] {
  const out: { end: string; year: number; per: "tw1" | "tw2" | "tw3" | "audit" }[] = [];
  for (let y = new Date(now).getUTCFullYear(); y >= new Date(now).getUTCFullYear() - 3 && out.length < n; y--) for (const [m, d, per] of [[12, 31, "audit"], [9, 30, "tw3"], [6, 30, "tw2"], [3, 31, "tw1"]] as const) {
    const t = Date.UTC(y, m - 1, d); if (t + 45 * 86_400_000 > now) continue;
    if (out.length < n) out.push({ end: `${y}-${String(m).padStart(2, "0")}-${d}`, year: y, per });
  }
  return out;
}

/** Gabungkan berkas-berkas menjadi baris kuartalan (terbaru dulu). Kuartal tanpa dua kumulatif berurutan tidak dibuat. */
export function buildQuarterly(files: FsFile[]): QRow[] {
  const ytd = new Map<string, Partial<Record<LineId, number>>>(), pit = new Map<string, Partial<Record<LineId, number>>>();
  const put = (m: Map<string, Partial<Record<LineId, number>>>, d: string, v: Record<string, number>) => { const a = m.get(d) ?? {}; Object.assign(a, v); m.set(d, a); };
  for (const f of files) {
    put(ytd, f.end, { ...f.is.cur, ...f.cf.cur }); put(ytd, f.pend, { ...f.is.pri, ...f.cf.pri });
    put(pit, f.end, f.bs.cur); put(pit, f.yeprev, f.bs.pri);
  }
  const qEnd = (d: string) => Number(d.slice(5, 7)) % 3 === 0 && /-(03-31|06-30|09-30|12-31)$/.test(d);
  const prevEnd = (d: string) => { const y = d.slice(0, 4), m = d.slice(5, 7); return m === "03" ? null : m === "06" ? `${y}-03-31` : m === "09" ? `${y}-06-30` : `${y}-09-30`; };
  const rows = new Map<string, QRow>();
  for (const [d, cum] of ytd) {
    if (!qEnd(d)) continue; const pe = prevEnd(d); const prev = pe ? ytd.get(pe) : null; const v: Partial<Record<LineId, number>> = {};
    for (const k of FLOW) { const a = cum[k]; if (!okNum(a)) continue; if (pe === null) v[k] = a; else { const b = prev?.[k]; if (okNum(b)) v[k] = a - b; } }
    if (Object.keys(v).length) rows.set(d, { date: d, v });
  }
  for (const [d, bs] of pit) { if (!qEnd(d)) continue; const r = rows.get(d) ?? { date: d, v: {} }; for (const k of STOCK) if (okNum(bs[k])) r.v[k] = bs[k]; if (Object.keys(r.v).length) rows.set(d, r); }
  const out = [...rows.values()].sort((a, b) => b.date.localeCompare(a.date));
  for (const r of out) { const c = r.v.cfo, x = r.v.capex; if (okNum(c) && okNum(x)) { r.v.capex = -Math.abs(x); r.v.fcf = c - Math.abs(x); } else if (okNum(x)) r.v.capex = -Math.abs(x); }
  return out;
}
