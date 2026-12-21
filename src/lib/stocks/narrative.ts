/**
 * Narrative vs Reality Detector: seberapa nyata eksposur bisnis emiten terhadap sebuah tema,
 * dibandingkan seberapa ramai narasinya. Murni dan deterministik; bukti diisi dari dokumen resmi.
 */
import { sentences } from "./docText";

export const THEMES = {
  ai: { label: "AI", re: /\b(AI|[Aa]rtificial [Ii]ntelligence|[Kk]ecerdasan [Bb]uatan|[Mm]achine [Ll]earning)\b/ },
  ev: { label: "Kendaraan listrik (EV)", re: /\b(EV|[Kk]endaraan [Ll]istrik|[Mm]obil [Ll]istrik|[Mm]otor [Ll]istrik|[Bb]us [Ll]istrik|[Bb]aterai|SPKLU|[Ee]lectric [Vv]ehicle)\b/ },
  nikel: { label: "Nikel", re: /\b([Nn]ikel|[Nn]ickel|NPI|HPAL|RKEF|[Ff]eronikel|MHP)\b/ },
  datacenter: { label: "Data center", re: /\b([Dd]ata ?[Cc]ent(er|re)|[Pp]usat [Dd]ata|[Hh]yperscale|[Cc]olocation)\b/ },
  energi: { label: "Energi terbarukan", re: /\b([Ee]nergi ([Bb]aru )?[Tt]erbarukan|EBT|PLTS|PLTA|PLTB|PLTP|PLTM|[Pp]anas [Bb]umi|[Gg]eothermal|[Ss]urya|[Ss]olar [Pp]anel|[Hh]idrogen|[Bb]ioenergi|[Rr]enewable)\b/ },
} as const;
export type ThemeId = keyof typeof THEMES;

export type Level = "wacana" | "komitmen" | "realisasi";
const PLAN = /\b(akan|berencana|rencana\w*|menjajaki|penjajakan|kajian|mengkaji|potensi|peluang|MoU|nota kesepahaman|target\w*|membidik|optimis\w*|prospek|visi|ingin)\b/i;
const DONE = /\b(membukukan|mencatat(kan)? (pendapatan|penjualan)|pendapatan dari|kontribusi|telah beroperasi|sudah beroperasi|mulai beroperasi|beroperasi komersial|memasok|telah mengirim)\b/i;
const BIND = /\b(kontrak|perjanjian jual beli|offtake|konstruksi|groundbreaking|peletakan batu pertama|belanja modal|capex|menginvestasikan|telah mengakuisisi)\b/i;

/** Label kalimat: bahasa rencana mengalahkan kata realisasi, supaya "akan memasok" tidak dihitung sebagai realisasi. */
export function levelOf(s: string): Level {
  if (PLAN.test(s)) return "wacana";
  if (DONE.test(s)) return "realisasi";
  return BIND.test(s) ? "komitmen" : "wacana";
}

export function themeSentences(text: string, theme: ThemeId): { quote: string; level: Level }[] {
  return sentences(text).filter((s) => THEMES[theme].re.test(s)).map((quote) => ({ quote, level: levelOf(quote) })).slice(0, 40);
}

/** Setiap dimensi: null = belum diperiksa (BUKAN nol). Nilai 0/"tidak ada" berarti sudah diperiksa dan tidak ditemukan. */
export interface Evidence {
  /** pendapatan dari tema, % dari total */
  revenuePct: number | null;
  /** nilai kontrak mengikat terkait tema (Rp). MoU tidak dihitung. */
  contractRp: number | null;
  /** total pendapatan setahun (Rp) sebagai pembanding kontrak */
  annualRevenueRp: number | null;
  /** porsi capex terealisasi untuk tema, % dari total capex */
  capexPct: number | null;
  capacity: "beroperasi" | "konstruksi" | "tidak ada" | null;
  operations: "komersial" | "uji coba" | "tidak ada" | null;
  sources: Partial<Record<Dim, string>>;
}
export type Dim = "revenue" | "contract" | "capex" | "capacity" | "operations";
export const EMPTY_EVIDENCE: Evidence = { revenuePct: null, contractRp: null, annualRevenueRp: null, capexPct: null, capacity: null, operations: null, sources: {} };

export const WEIGHTS: Record<Dim, number> = { revenue: 40, contract: 20, capex: 15, capacity: 15, operations: 10 };
export const DIM_LABEL: Record<Dim, string> = { revenue: "Kontribusi pendapatan", contract: "Kontrak mengikat", capex: "Capex terealisasi", capacity: "Kapasitas", operations: "Realisasi bisnis" };

const ratio = (x: number, full: number) => Math.min(1, Math.max(0, x / full));

export function dimensionPoints(e: Evidence): { dim: Dim; points: number | null; why: string }[] {
  const one = (dim: Dim, value: number | null, why: string) => {
    if (value === null) return { dim, points: null, why: "belum diperiksa" };
    // Klaim positif tanpa sumber tidak dihitung.
    if (value > 0 && !e.sources[dim]?.trim()) return { dim, points: null, why: "sumber belum diisi, tidak dihitung" };
    return { dim, points: Math.round(value * WEIGHTS[dim]), why };
  };
  const rev = e.annualRevenueRp;
  return [
    one("revenue", e.revenuePct === null ? null : ratio(e.revenuePct, 30), `${e.revenuePct}% pendapatan (penuh pada 30%)`),
    one("contract", e.contractRp === null ? null : e.contractRp === 0 ? 0 : rev && rev > 0 ? ratio(e.contractRp / rev, 0.2) : null, rev ? `${((100 * (e.contractRp ?? 0)) / rev).toFixed(1)}% dari pendapatan setahun (penuh pada 20%)` : ""),
    one("capex", e.capexPct === null ? null : ratio(e.capexPct, 30), `${e.capexPct}% capex (penuh pada 30%)`),
    one("capacity", e.capacity === null ? null : e.capacity === "beroperasi" ? 1 : e.capacity === "konstruksi" ? 0.5 : 0, `kapasitas ${e.capacity}`),
    one("operations", e.operations === null ? null : e.operations === "komersial" ? 1 : e.operations === "uji coba" ? 0.4 : 0, `operasi ${e.operations}`),
  ];
}

export interface NarrativeSignals {
  /** jumlah berita yang menyebut emiten dan tema */
  news: number;
  /** jumlah kalimat bernada rencana/wacana tentang tema di dokumen yang ditempel */
  planSentences: number;
  /** return 3 bulan emiten dikurangi median sektor (poin persen); null bila tidak tersedia */
  excessReturn3m: number | null;
}

export function narrativeScore(n: NarrativeSignals): { score: number; parts: { label: string; points: number; max: number }[] } {
  const parts = [
    { label: `Berita menyebut tema (${n.news})`, points: Math.round(ratio(n.news, 5) * 40), max: 40 },
    { label: `Kalimat rencana/wacana di dokumen (${n.planSentences})`, points: Math.round(ratio(n.planSentences, 5) * 35), max: 35 },
    { label: n.excessReturn3m === null ? "Harga 3 bulan vs sektor (tidak ada data)" : `Harga 3 bulan vs sektor (${n.excessReturn3m > 0 ? "+" : ""}${n.excessReturn3m.toFixed(1)} poin)`, points: Math.round(ratio(n.excessReturn3m ?? 0, 30) * 25), max: 25 },
  ];
  return { score: parts.reduce((a, p) => a + p.points, 0), parts };
}

export type Verdict = "Eksposur nyata" | "Eksposur sebagian" | "Narasi mendahului bisnis" | "Belum terlihat" | "Belum cukup diperiksa";

export function assess(e: Evidence, n: NarrativeSignals) {
  const dims = dimensionPoints(e);
  const low = dims.reduce((a, d) => a + (d.points ?? 0), 0);
  const high = low + dims.reduce((a, d) => a + (d.points === null ? WEIGHTS[d.dim] : 0), 0);
  const checked = dims.filter((d) => d.points !== null).length;
  const narrative = narrativeScore(n);
  const weak: Verdict = narrative.score >= 40 ? "Narasi mendahului bisnis" : "Belum terlihat";
  let verdict: Verdict;
  if (low >= 50) verdict = "Eksposur nyata";
  else if (high < 20) verdict = weak;
  else if (checked < 3) verdict = "Belum cukup diperiksa";
  else verdict = low >= 20 ? "Eksposur sebagian" : weak;
  return { dims, low, high, checked, narrative, verdict, provisional: checked < 5 };
}
