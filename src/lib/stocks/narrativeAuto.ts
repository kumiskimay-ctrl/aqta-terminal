/**
 * Narrative vs Reality otomatis: mengubah teks dokumen resmi (laporan tahunan, laporan keuangan, paparan publik)
 * menjadi bukti bisnis. Murni dan deterministik: tanpa LLM, tanpa I/O, jadi gratis dan bisa diuji.
 *
 * Prinsip validitas:
 *  1. Setiap angka berasal dari SATU kalimat di dokumen; kalimat, nama dokumen, dan halaman disimpan sebagai sumber.
 *  2. Kalimat bernada rencana/target/MoU tidak pernah dihitung sebagai realisasi.
 *  3. Dimensi yang tidak ditemukan tetap null (rentang skor), BUKAN nol. Nol hanya bila laporan tahunan penuh
 *     sudah dibaca dan tidak menyebut tema sama sekali.
 *  4. Pilihan konservatif bila ada beberapa angka: persentase diambil yang terkecil.
 */
import { extractPromises, type Candidate } from "./promises";
import { sentences } from "./docText";
import { EMPTY_EVIDENCE, THEMES, levelOf, type Dim, type Evidence, type Level, type ThemeId } from "./narrative";

export type DocKind = "tahunan" | "keuangan" | "paparan" | "lain";
export const KIND_LABEL: Record<Exclude<DocKind, "lain">, string> = { tahunan: "Laporan Tahunan", keuangan: "Laporan Keuangan", paparan: "Paparan Publik" };
const KIND_RANK: Record<DocKind, number> = { tahunan: 0, keuangan: 1, paparan: 2, lain: 3 };

export function docKind(title: string): DocKind {
  if (/laporan\s+tahunan|annual\s+report/i.test(title)) return "tahunan";
  if (/paparan\s+publik|public\s+expose/i.test(title)) return "paparan";
  if (/laporan\s+keuangan|financial\s+statement/i.test(title)) return "keuangan";
  return "lain";
}
export const docYear = (title: string): number | null => {
  const m = title.match(/\b(20[12]\d)\b/g);
  return m ? Number(m[m.length - 1]) : null;
};

export interface DocHit { page: number; quote: string; level: Level }
/** Ringkasan satu dokumen: hanya kalimat bertema + nomor halaman. Teks penuh tidak disimpan. */
export interface DocDigest {
  /** janji/target berangka yang terbaca otomatis dari teks dokumen (hanya paparan publik dan laporan tahunan) */
  promises?: Candidate[];
  url: string;
  title: string;
  kind: DocKind;
  year: number | null;
  at: number;
  pages: number;
  chars: number;
  hits: Record<ThemeId, DocHit[]>;
}

const THEME_IDS = Object.keys(THEMES) as ThemeId[];
export const emptyHits = (): Record<ThemeId, DocHit[]> => ({ ai: [], ev: [], nikel: [], datacenter: [], energi: [] });

export function digestPages(meta: { url: string; title: string; at: number }, pages: string[]): DocDigest {
  const hits = emptyHits();
  pages.forEach((text, i) => {
    for (const s of sentences(text)) {
      for (const t of THEME_IDS) {
        if (hits[t].length < 30 && THEMES[t].re.test(s)) hits[t].push({ page: i + 1, quote: s.slice(0, 400), level: levelOf(s) });
      }
    }
  });
  const kind = docKind(meta.title), year = docYear(meta.title);
  const promises = kind === "paparan" || kind === "tahunan" ? extractPromises(pages.join("\n"), year ?? new Date(meta.at).getFullYear(), 40) : undefined;
  return { ...meta, promises, kind, year, pages: pages.length, chars: pages.reduce((a, p) => a + p.length, 0), hits };
}

// ---------- angka ----------

/** Angka gaya Indonesia: "1.200,5" -> 1200.5; "1,2" -> 1.2; "2.500" -> 2500. */
export function parseIdNumber(raw: string): number | null {
  const s = raw.trim().replace(/[.,]+$/, "");
  if (!/^\d[\d.,]*$/.test(s)) return null;
  const dot = s.lastIndexOf("."), com = s.lastIndexOf(",");
  let t: string;
  if (dot >= 0 && com >= 0) {
    const dec = Math.max(dot, com);
    t = `${s.slice(0, dec).replace(/[.,]/g, "")}.${s.slice(dec + 1)}`;
  } else if (dot >= 0 || com >= 0) {
    const sep = dot >= 0 ? "." : ",";
    const parts = s.split(sep);
    t = parts.length > 2 || parts[1].length === 3 ? parts.join("") : `${parts[0]}.${parts[1]}`;
  } else t = s;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

const UNIT: Record<string, number> = { triliun: 1e12, miliar: 1e9, milyar: 1e9, juta: 1e6, ribu: 1e3 };

/** Nilai rupiah dalam kalimat. USD dan mata uang lain sengaja diabaikan (tanpa kurs, tidak dikonversi). */
export function rupiahIn(s: string): number[] {
  const out: number[] = [];
  const re = /(?:Rp\.?|IDR)\s*(\d[\d.,]*)\s*(triliun|miliar|milyar|juta|ribu)?|(\d[\d.,]*)\s*(triliun|miliar|milyar|juta)\s+rupiah/gi;
  for (const m of s.matchAll(re)) {
    const n = parseIdNumber(m[1] ?? m[3] ?? "");
    const unit = (m[2] ?? m[4] ?? "").toLowerCase();
    if (n === null) continue;
    const v = n * (UNIT[unit] ?? 1);
    if (v >= 1e8) out.push(v);
  }
  return out;
}

export function percentIn(s: string): number[] {
  const out: number[] = [];
  for (const m of s.matchAll(/(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:%|persen)/gi)) {
    const n = parseIdNumber(m[1]);
    if (n !== null && n >= 0 && n <= 100) out.push(n);
  }
  return out;
}

// ---------- aturan per dimensi ----------

const PLAN = /\b(akan|berencana|rencana\w*|menjajaki|penjajakan|kajian|mengkaji|potensi|peluang|MoU|nota kesepahaman|target\w*|proyeksi|diproyeksikan|diharapkan|membidik|optimis\w*|prospek|visi|ingin|calon|negosiasi)\b/i;
const GROWTH = /\b(naik|turun|tumbuh|meningkat|menurun|kenaikan|penurunan|pertumbuhan|growth|yoy|dibandingkan|CAGR|margin|laba|profit)\b/i;
const REV_WORD = /\b(pendapatan|penjualan|revenue|kontribusi|berkontribusi)\b/i;
const SHARE_WORD = /\b(total|keseluruhan|konsolidasi\w*|porsi|berkontribusi|kontribusi|dari pendapatan|terhadap pendapatan)\b/i;
const CONTRACT_WORD = /\b(kontrak|PPA|power purchase|perjanjian jual beli|offtake|jual beli tenaga listrik)\b/i;
const SIGNED = /\b(menandatangani|ditandatangani|memperoleh|mendapatkan|memenangkan|nilai kontrak|kontrak (?:senilai|bernilai))\b/i;
const CAPEX_WORD = /\b(capex|belanja modal)\b/i;
const CAPEX_REAL = /\b(realisasi|terealisasi|direalisasikan|digunakan|diserap|telah)\b/i;
const CAPACITY_WORD = /\b(MW|GW|MWp|kapasitas|kWh|MWh)\b/i;
const OPERATING = /\b(sudah beroperasi|telah beroperasi|mulai beroperasi|beroperasi|COD|commercial operation|terpasang)\b/i;
const BUILDING = /\b(konstruksi|pembangunan|sedang dibangun|dibangun|groundbreaking|peletakan batu pertama)\b/i;
const COMMERCIAL = /\b(beroperasi komersial|COD|commercial operation|memasok|pendapatan dari|telah beroperasi secara komersial)\b/i;
const TRIAL = /\b(uji coba|commissioning|trial|pra-operasi|pre-operasi)\b/i;

export type DimStatus = "ditemukan" | "tidak ditemukan" | "tidak ada" | "tidak dicek";
export interface AutoQuote { dim: Dim | "narasi"; doc: string; page: number; quote: string; level: Level }
export interface AutoTheme {
  evidence: Evidence;
  status: Record<Dim, DimStatus>;
  quotes: AutoQuote[];
  /** jumlah kalimat bernada rencana tentang tema di dokumen (unik) */
  planCount: number;
  docsRead: number;
}

const label = (d: DocDigest) => `${d.kind === "lain" ? "Dokumen" : KIND_LABEL[d.kind]}${d.year ? ` ${d.year}` : ""}`;
const src = (d: DocDigest, h: DocHit) => `${label(d)}, hlm ${h.page}: “${h.quote.slice(0, 260)}”`;
const ALL_DIMS: Dim[] = ["revenue", "contract", "capex", "capacity", "operations"];

export const ordered = (docs: DocDigest[]) => [...docs].sort((a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind] || b.at - a.at);

/** Laporan tahunan lengkap yang benar-benar terbaca; syarat untuk menyimpulkan "tema ini tidak disebut". */
export const fullAnnual = (docs: DocDigest[]) => docs.find((d) => d.kind === "tahunan" && d.chars >= 15_000 && d.pages >= 20);

export function buildEvidence(theme: ThemeId, docsIn: DocDigest[]): AutoTheme {
  const docs = ordered(docsIn);
  const ev: Evidence = { ...EMPTY_EVIDENCE, sources: {} };
  const quotes: AutoQuote[] = [];
  const status = Object.fromEntries(ALL_DIMS.map((d) => [d, docs.length ? "tidak ditemukan" : "tidak dicek"])) as Record<Dim, DimStatus>;
  const hitsOf = (d: DocDigest) => d.hits[theme] ?? [];
  const mark = (dim: Dim, d: DocDigest, h: DocHit) => quotes.push({ dim, doc: label(d), page: h.page, quote: h.quote, level: h.level });

  const totalHits = docs.reduce((a, d) => a + hitsOf(d).length, 0);
  const annual = fullAnnual(docs);
  if (annual && totalHits === 0) {
    const why = `${label(annual)} (${annual.pages} hlm) dibaca penuh: tidak ada kalimat tentang ${THEMES[theme].label}`;
    return {
      evidence: { ...ev, revenuePct: 0, contractRp: 0, capexPct: 0, capacity: "tidak ada", operations: "tidak ada", sources: Object.fromEntries(ALL_DIMS.map((d) => [d, why])) },
      status: Object.fromEntries(ALL_DIMS.map((d) => [d, "tidak ada"])) as Record<Dim, DimStatus>,
      quotes: [],
      planCount: 0,
      docsRead: docs.length,
    };
  }

  // revenue: dokumen berprioritas tertinggi yang punya kandidat; ambil persentase terkecil (konservatif)
  for (const d of docs) {
    const c = hitsOf(d).flatMap((h) => (REV_WORD.test(h.quote) && SHARE_WORD.test(h.quote) && !GROWTH.test(h.quote) && !PLAN.test(h.quote) ? percentIn(h.quote).map((p) => ({ p, h })) : []));
    if (c.length) {
      const best = c.reduce((a, b) => (b.p < a.p ? b : a));
      ev.revenuePct = best.p;
      ev.sources.revenue = src(d, best.h);
      status.revenue = "ditemukan";
      mark("revenue", d, best.h);
      break;
    }
  }

  // contract: jumlah nilai unik per dokumen; ambil dokumen dengan total terbesar (hindari hitung ganda antardokumen)
  let bestSum = 0;
  for (const d of docs) {
    const seen = new Map<number, DocHit>();
    for (const h of hitsOf(d)) {
      if (!CONTRACT_WORD.test(h.quote) || !SIGNED.test(h.quote) || PLAN.test(h.quote)) continue;
      for (const v of rupiahIn(h.quote)) if (!seen.has(v)) seen.set(v, h);
    }
    const sum = [...seen.keys()].reduce((a, b) => a + b, 0);
    if (sum > bestSum) {
      bestSum = sum;
      ev.contractRp = sum;
      const first = [...seen.values()][0];
      ev.sources.contract = `${src(d, first)}${seen.size > 1 ? ` (+${seen.size - 1} kontrak lain di dokumen yang sama)` : ""}`;
      status.contract = "ditemukan";
      quotes.splice(0, quotes.length, ...quotes.filter((q) => q.dim !== "contract"));
      for (const h of seen.values()) mark("contract", d, h);
    }
  }

  for (const d of docs) {
    const c = hitsOf(d).flatMap((h) => (CAPEX_WORD.test(h.quote) && CAPEX_REAL.test(h.quote) && /\btotal\b/i.test(h.quote) && !GROWTH.test(h.quote) && !PLAN.test(h.quote) ? percentIn(h.quote).map((p) => ({ p, h })) : []));
    if (c.length) {
      const best = c.reduce((a, b) => (b.p < a.p ? b : a));
      ev.capexPct = best.p;
      ev.sources.capex = src(d, best.h);
      status.capex = "ditemukan";
      mark("capex", d, best.h);
      break;
    }
  }

  // kapasitas dan operasi: bukti terbaik di antara semua dokumen (beroperasi > konstruksi; komersial > uji coba)
  const rank = { cap: { konstruksi: 1, beroperasi: 2 }, ops: { "uji coba": 1, komersial: 2 } } as const;
  for (const d of docs) {
    for (const h of hitsOf(d)) {
      if (PLAN.test(h.quote)) continue;
      if (CAPACITY_WORD.test(h.quote)) {
        const v = OPERATING.test(h.quote) ? "beroperasi" : BUILDING.test(h.quote) ? "konstruksi" : null;
        if (v && (ev.capacity === null || ev.capacity === "tidak ada" || rank.cap[v] > rank.cap[ev.capacity])) {
          ev.capacity = v;
          ev.sources.capacity = src(d, h);
          status.capacity = "ditemukan";
          quotes.splice(0, quotes.length, ...quotes.filter((q) => q.dim !== "capacity"));
          mark("capacity", d, h);
        }
      }
      const o = COMMERCIAL.test(h.quote) ? "komersial" : TRIAL.test(h.quote) ? "uji coba" : null;
      if (o && (ev.operations === null || ev.operations === "tidak ada" || rank.ops[o] > rank.ops[ev.operations])) {
        ev.operations = o;
        ev.sources.operations = src(d, h);
        status.operations = "ditemukan";
        quotes.splice(0, quotes.length, ...quotes.filter((q) => q.dim !== "operations"));
        mark("operations", d, h);
      }
    }
  }

  const plan = new Set<string>();
  for (const d of docs) for (const h of hitsOf(d)) if (h.level === "wacana") plan.add(h.quote.toLowerCase());
  return { evidence: ev, status, quotes, planCount: plan.size, docsRead: docs.length };
}

// ---------- bentuk data tersimpan ----------

export interface StoredDoc { title: string; url: string; kind: DocKind; year: number | null; at: number; pages: number; chars: number }
export interface StoredNarrative {
  /** tanggal WIB YYYY-MM-DD saat dihitung */
  date: string;
  at: number;
  complete: boolean;
  docs: StoredDoc[];
  errors: string[];
  themes: Record<ThemeId, AutoTheme>;
  /** janji manajemen otomatis dari dokumen terbaru */
  promises?: (Candidate & { docTitle: string; docKind: DocKind; docAt: number; docUrl: string })[];
  signals: { news30d: Record<ThemeId, number>; excess3m: number | null };
}
