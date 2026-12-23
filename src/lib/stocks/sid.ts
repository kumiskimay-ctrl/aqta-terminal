/**
 * Jumlah SID (Single Investor ID) per saham dari "Laporan Bulanan Registrasi Pemegang Efek" yang dilaporkan emiten ke BEI.
 * Murni: menerima teks PDF yang sudah diekstrak, tidak membuka berkas sendiri.
 */

export interface LbreRow {
  /** jumlah pemegang saham nasabah pemilik SID, bulan sebelumnya dan bulan laporan */
  prev: number | null;
  cur: number;
  /** persentase free float pada bulan laporan (%), bila terbaca */
  ffPct: number | null;
}
export interface LbreParsed extends LbreRow {
  /** bulan laporan, format YYYY-MM */
  period: string | null;
}

const MONTHS: Record<string, string> = {
  januari: "01", februari: "02", maret: "03", april: "04", mei: "05", juni: "06", juli: "07", agustus: "08", september: "09", oktober: "10", november: "11", desember: "12",
  january: "01", february: "02", march: "03", may: "05", june: "06", july: "07", august: "08", october: "10", december: "12",
};

/** "808.353" atau "808,353" → 808353. Jumlah SID selalu bilangan bulat, jadi titik dan koma keduanya pemisah ribuan (emiten memakai format berbeda). */
const intId = (s: string): number | null => {
  const n = Number(s.replace(/[.,]/g, ""));
  return Number.isFinite(n) ? n : null;
};
/** "42,38" → 42.38 */
const pctId = (s: string): number | null => {
  const n = Number(s.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

const SID_ID = /Jumlah\s+Pemegang\s+Saham\s+Nasabah\s+Pemilik\s+SID\s+Bulan\s+Sebelumnya\s+Bulan\s+Sekarang\s+Perubahan\s+(-?[\d.,]+)\s+(-?[\d.,]+)\s+(-?[\d.,]+)/i;
const SID_EN = /Number\s+of\s+Shareholders\s+with\s+SID\s+Previous\s+Month\s+Current\s+Month\s+Change\s+(-?[\d.,]+)\s+(-?[\d.,]+)\s+(-?[\d.,]+)/i;
const FF_ID = /Persentase\s+Saham\s+Free\s+Float\s+(\d[\d.,]*)\s*%\s+(\d[\d.,]*)\s*%/i;
const PERIOD_ID = /akhir\s+bulan\s+([A-Za-z]+)\s+(\d{4})/i;

/** Baca jumlah SID (dan free float) dari teks seluruh laporan. Null bila bagian SID tidak ditemukan atau tidak masuk akal. */
export function parseLbre(text: string): LbreParsed | null {
  const flat = text.replace(/\u00a0/g, " ");
  let prev: number | null = null;
  let cur: number | null = null;
  const m = SID_ID.exec(flat);
  if (m) { prev = intId(m[1]); cur = intId(m[2]); }
  else {
    const e = SID_EN.exec(flat);
    if (e) { prev = intId(e[1]); cur = intId(e[2]); }
  }
  if (cur == null || !Number.isInteger(cur) || cur < 0 || cur > 1e8) return null;
  if (prev != null && (!Number.isInteger(prev) || prev < 0 || prev > 1e8)) prev = null;
  const f = FF_ID.exec(flat);
  const ff = f ? pctId(f[2]) : null;
  const p = PERIOD_ID.exec(flat);
  const mm = p ? MONTHS[p[1].toLowerCase()] : undefined;
  return { prev, cur, ffPct: ff != null && ff >= 0 && ff <= 100 ? ff : null, period: p && mm ? `${p[2]}-${mm}` : null };
}

export interface SidBatch { period: string; rows: { c: string; prev: number | null; cur: number; ff: number | null }[] }

/** Validasi kiriman dari browser admin. */
export function sanitizeSid(input: unknown): SidBatch | null {
  const o = input as { period?: unknown; rows?: unknown } | null;
  if (!o || typeof o.period !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(o.period) || !Array.isArray(o.rows)) return null;
  const rows: SidBatch["rows"] = [];
  for (const r of o.rows.slice(0, 1500)) {
    const x = r as Record<string, unknown>;
    const cur = x.cur;
    if (typeof x.c !== "string" || !/^[A-Z]{4}$/.test(x.c) || typeof cur !== "number" || !Number.isInteger(cur) || cur < 0 || cur > 1e8) continue;
    const prev = typeof x.prev === "number" && Number.isInteger(x.prev) && x.prev >= 0 && x.prev <= 1e8 ? x.prev : null;
    const ff = typeof x.ff === "number" && x.ff >= 0 && x.ff <= 100 ? x.ff : null;
    rows.push({ c: x.c, prev, cur, ff });
  }
  return rows.length ? { period: o.period, rows } : null;
}
