/**
 * Management Promise Tracker: ekstraksi target dari teks publikasi resmi dan skor kredibilitas.
 * Murni dan deterministik. Angka hanya berasal dari teks dokumen atau isian pengguna.
 */
import { sentences } from "./docText";

export const DOC_TYPES = ["Public Expose", "Laporan tahunan", "Laporan keuangan", "Keterbukaan informasi", "Siaran pers resmi"] as const;
export type DocType = (typeof DOC_TYPES)[number];

/** min: minimal sekian (lebih tinggi lebih baik); max: paling banyak (lebih rendah lebih baik); tepat: anggaran (mis. capex); milestone: kejadian. */
export type Kind = "min" | "max" | "tepat" | "milestone";
export type Milestone = "tercapai" | "sebagian" | "terlambat" | "gagal";

export interface PromiseItem {
  id: string;
  code: string;
  metric: string;
  kind: Kind;
  /** nilai dalam satuan dasar (Rupiah penuh, persen, jumlah unit). Untuk rentang: batas bawah. */
  target: number | null;
  targetHigh: number | null;
  unit: string;
  year: number;
  source: { type: DocType; title: string; date: string; url: string; quote: string };
  actual: number | null;
  milestone: Milestone | null;
  actualSource: string;
  /** target yang direvisi di tengah periode (skor tetap memakai target awal) */
  revised: number | null;
}

export interface Candidate { metric: string; kind: Kind; target: number | null; targetHigh: number | null; unit: string; year: number; yearAssumed: boolean; quote: string }

const METRICS: [string, RegExp, Kind][] = [
  ["Capex", /\b(capex|belanja modal|capital expenditure)\b/i, "tepat"],
  ["Laba bersih", /\b(laba bersih|net profit|net income)\b/i, "min"],
  ["EBITDA", /\bebitda\b/i, "min"],
  ["Margin", /\b(margin|npm|gpm|nim)\b/i, "min"],
  ["Pendapatan", /\b(pendapatan|penjualan|revenue|top ?line|omzet|marketing sales|pra ?penjualan)\b/i, "min"],
  ["Kredit/pembiayaan", /\b(kredit|pembiayaan)\b/i, "min"],
  ["Rasio biaya/NPL", /\b(npl|npf|cost of credit|cir|cost to income|biaya produksi|cash cost)\b/i, "max"],
  ["Utang", /\b(utang|der|gearing|leverage)\b/i, "max"],
  ["Volume produksi/penjualan", /\b(produksi|volume|kapasitas)\b/i, "min"],
  ["Ekspansi jaringan", /\b(gerai|toko|cabang|menara|tower|unit|spklu|kamar)\b/i, "min"],
  ["Dividen", /\b(dividen|payout)\b/i, "min"],
];

const CUE = /\b(target\w*|menargetkan|ditargetkan|proyeksi\w*|memproyeksikan|diproyeksikan|membidik|dibidik|berencana|rencana\w*|akan|optimis\w*|guidance|outlook|mengalokasikan|dianggarkan|menganggarkan|expects?|aims?|plans? to)\b/i;
const EVENT = /\b(beroperasi|operasional|selesai|rampung|cod|commissioning|diresmikan|meresmikan|membangun|meluncurkan|peluncuran|akuisisi|mengakuisisi|ekspansi|ipo)\b/i;

const SCALE: Record<string, number> = { ribu: 1e3, juta: 1e6, miliar: 1e9, milyar: 1e9, triliun: 1e12, trillion: 1e12, billion: 1e9, million: 1e6 };

/** "1.500" → 1500, "1,5" → 1.5, "1.234,5" → 1234.5, "1,234.5" → 1234.5 */
export function parseNumber(raw: string): number {
  const dot = raw.lastIndexOf(".");
  const comma = raw.lastIndexOf(",");
  if (dot >= 0 && comma >= 0) return Number(dot > comma ? raw.replace(/,/g, "") : raw.replace(/\./g, "").replace(",", "."));
  if (dot >= 0) return Number(/^\d{1,3}(\.\d{3})+$/.test(raw) ? raw.replace(/\./g, "") : raw);
  return Number(raw.replace(",", "."));
}

const NUM = String.raw`\d+(?:[.,]\d+)*`;
const CUR = String.raw`(?:(Rp|US\$|USD|IDR)\s?)?`;
const SCL = String.raw`(?:\s?(ribu|juta|miliar|milyar|triliun|trillion|billion|million)\b)?`;
const UNIT = String.raw`(?:\s?(%|persen\b|bps\b|ton\b|gerai\b|toko\b|cabang\b|unit\b|menara\b|tower\b|MWp?\b|GWh?\b|barel\b|hektare?\b|km\b|kamar\b|SPKLU\b|x\b|kali\b))?`;
const VALUE = new RegExp(`(?<![\\w.,])${CUR}(${NUM})${SCL}${UNIT}(?:\\s?(?:-|–|—|hingga|sampai)\\s?${CUR}(${NUM})${SCL}${UNIT})?`, "gi");

export interface Value { low: number; high: number | null; unit: string; index: number }

/** Angka bersatuan dalam kalimat. Angka tanpa mata uang, skala, atau satuan (tahun, tanggal, nomor) diabaikan. */
export function findValues(s: string): Value[] {
  const out: Value[] = [];
  for (const m of s.matchAll(VALUE)) {
    const [, cur1, n1, sc1, u1, cur2, n2, sc2, u2] = m;
    const cur = cur1 ?? cur2;
    const scale = (sc1 ?? sc2)?.toLowerCase();
    const rawUnit = u1 ?? u2;
    if (!cur && !scale && !rawUnit) continue;
    const mult = (x?: string) => (x ? SCALE[x.toLowerCase()] : scale ? SCALE[scale] : 1);
    let unit = rawUnit ? rawUnit.toLowerCase().replace("persen", "%") : "";
    if (cur) unit = /us/i.test(cur) ? "US$" : "Rp";
    const low = parseNumber(n1) * mult(sc1);
    const high = n2 ? parseNumber(n2) * mult(sc2) : null;
    if (!Number.isFinite(low)) continue;
    out.push({ low, high: high != null && Number.isFinite(high) && high > low ? high : null, unit, index: m.index });
  }
  return out;
}

export function yearOf(s: string, docYear: number): { year: number; assumed: boolean } {
  if (/\btahun depan\b/i.test(s)) return { year: docYear + 1, assumed: false };
  if (/\btahun ini\b/i.test(s)) return { year: docYear, assumed: false };
  const years = [...s.matchAll(/\b(?:FY\s?)?(20\d{2})\b|\bFY\s?(\d{2})\b/gi)].map((m) => Number(m[1] ?? `20${m[2]}`)).filter((y) => y >= docYear && y <= docYear + 15);
  return years.length ? { year: years[years.length - 1], assumed: false } : { year: docYear, assumed: true };
}

const lastMetric = (s: string, before: number) => {
  let best: { name: string; kind: Kind; at: number } | null = null;
  let first: { name: string; kind: Kind; at: number } | null = null;
  for (const [name, re, kind] of METRICS) {
    for (const m of s.matchAll(new RegExp(re.source, "gi"))) {
      if (m.index < before && (!best || m.index > best.at)) best = { name, kind, at: m.index };
      if (!first || m.index < first.at) first = { name, kind, at: m.index };
    }
  }
  return best ?? first;
};

/** `trusted` = kalimat sudah dipilih (mis. oleh AI), jadi kata isyarat target tidak diwajibkan. */
export function candidatesFrom(s: string, docYear: number, trusted = false): Candidate[] {
  if (!trusted && !CUE.test(s)) return [];
  const { year, assumed } = yearOf(s, docYear);
  const base = { year, yearAssumed: assumed, quote: s };
  const out: Candidate[] = [];
  for (const v of findValues(s)) {
    const metric = lastMetric(s, v.index);
    if (!metric) continue;
    const isMax = /\b(maksimal|maksimum|di ?bawah|paling banyak|tidak lebih dari|ditekan|menekan)\b/i.test(s.slice(Math.max(0, v.index - 45), v.index));
    const growth = v.unit === "%" && /\b(tumbuh|pertumbuhan|naik|kenaikan|meningkat|peningkatan|growth)\b/i.test(s);
    out.push({ ...base, metric: growth ? `Pertumbuhan ${metric.name.toLowerCase()}` : metric.name, kind: isMax ? "max" : metric.kind, target: v.low, targetHigh: v.high, unit: v.unit });
  }
  if (!out.length && EVENT.test(s)) out.push({ ...base, metric: "Milestone proyek", kind: "milestone", target: null, targetHigh: null, unit: "" });
  return out;
}

export function extractPromises(text: string, docYear: number, max = 60): Candidate[] {
  const seen = new Set<string>();
  return sentences(text)
    .flatMap((s) => candidatesFrom(s, docYear))
    .filter((c) => {
      const k = `${c.metric}|${c.year}|${c.target}|${c.targetHigh}|${c.kind === "milestone" ? c.quote : ""}`;
      return !seen.has(k) && !!seen.add(k);
    })
    .slice(0, max);
}

// ───────────── Skor ─────────────
export const METHOD = {
  /** kekurangan relatif yang membuat nilai butir menjadi 0 */
  zeroAt: 0.3,
  /** toleransi anggaran (kind "tepat") sebelum nilai berkurang */
  tolerance: 0.05,
  recency: 0.8,
  revisionPenalty: 0.8,
  minItems: 3,
  milestone: { tercapai: 100, sebagian: 50, terlambat: 40, gagal: 0 } as Record<Milestone, number>,
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

export interface ItemScore { score: number; gap: number | null; revisedDown: boolean }

/** Nilai 0–100 satu janji; null bila realisasi belum diisi. */
export function scoreItem(p: PromiseItem): ItemScore | null {
  const revisedDown = isNum(p.revised) && isNum(p.target) && (p.kind === "max" ? p.revised > p.target : p.revised < p.target);
  const done = (score: number, gap: number | null): ItemScore => ({ score: Math.round(score * (revisedDown ? METHOD.revisionPenalty : 1)), gap, revisedDown });
  if (p.kind === "milestone") return p.milestone ? done(METHOD.milestone[p.milestone], null) : null;
  if (!isNum(p.actual) || !isNum(p.target)) return null;
  const hi = isNum(p.targetHigh) ? p.targetHigh : p.target;
  // gap = kekurangan relatif terhadap batas yang dijanjikan (0 bila terpenuhi)
  let miss: number;
  let ref: number;
  if (p.kind === "min") { ref = p.target; miss = p.target - p.actual; }
  else if (p.kind === "max") { ref = hi; miss = p.actual - hi; }
  else {
    ref = p.actual < p.target ? p.target : hi;
    miss = p.actual < p.target ? p.target - p.actual : Math.max(0, p.actual - hi);
  }
  const gap = ref === 0 ? (miss > 0 ? 1 : 0) : Math.max(0, miss) / Math.abs(ref);
  const free = p.kind === "tepat" ? METHOD.tolerance : 0;
  return done(100 * clamp01(1 - Math.max(0, gap - free) / METHOD.zeroAt), gap);
}

/** Realisasi tahun buku Y dianggap sudah jatuh tempo setelah 30 April Y+1 (batas penyampaian laporan tahunan). */
export const isDue = (year: number, now = Date.now()) => now > Date.UTC(year + 1, 3, 30);

export interface Credibility {
  score: number | null;
  confidence: "rendah" | "sedang" | "tinggi" | null;
  evaluated: number;
  total: number;
  /** jatuh tempo tetapi realisasi belum diisi */
  unreported: number;
  hitRate: number | null;
  revisedDown: number;
  byYear: { year: number; n: number; avg: number; met: number }[];
}

export function credibility(items: PromiseItem[], now = Date.now()): Credibility {
  const scored = items.map((p) => ({ p, s: scoreItem(p) })).filter((x): x is { p: PromiseItem; s: ItemScore } => x.s !== null);
  const latest = Math.max(0, ...scored.map((x) => x.p.year));
  let sw = 0;
  let swx = 0;
  for (const { p, s } of scored) {
    const w = METHOD.recency ** (latest - p.year);
    sw += w;
    swx += w * s.score;
  }
  const years = [...new Set(scored.map((x) => x.p.year))].sort();
  const n = scored.length;
  const enough = n >= METHOD.minItems;
  return {
    score: enough ? Math.round(swx / sw) : null,
    confidence: !enough ? null : n >= 10 && years.length >= 3 ? "tinggi" : n >= 5 && years.length >= 2 ? "sedang" : "rendah",
    evaluated: n,
    total: items.length,
    unreported: items.filter((p) => isDue(p.year, now) && scoreItem(p) === null).length,
    hitRate: n ? Math.round((scored.filter((x) => x.s.gap === 0 || (x.p.kind === "milestone" && x.p.milestone === "tercapai")).length / n) * 100) : null,
    revisedDown: scored.filter((x) => x.s.revisedDown).length,
    byYear: years.map((year) => {
      const g = scored.filter((x) => x.p.year === year);
      return { year, n: g.length, avg: Math.round(g.reduce((a, x) => a + x.s.score, 0) / g.length), met: g.filter((x) => x.s.gap === 0 || x.p.milestone === "tercapai").length };
    }),
  };
}
