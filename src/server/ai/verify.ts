import type { Analysis, Packet } from "../../lib/ai/types";

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const strings = (v: unknown): string[] => list(v).map(str).filter(Boolean);

/** Ambil objek JSON dari jawaban LLM (boleh terbungkus ``` atau teks lain). null bila bentuknya tidak valid. */
export function parseAnalysis(text: string): Analysis | null {
  let raw: Obj;
  try {
    raw = obj(JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)));
  } catch {
    return null;
  }
  const judul = str(raw.judul);
  const ringkasan = str(raw.ringkasan);
  if (!judul || !ringkasan) return null;
  return {
    judul,
    ringkasan,
    fakta: list(raw.fakta).map(obj).map((f) => ({ t: str(f.t), src: strings(f.src) })).filter((f) => f.t),
    interpretasi: list(raw.interpretasi).map(obj).map((i) => ({ t: str(i.t), alasan: str(i.alasan) })).filter((i) => i.t && i.alasan),
    prediksi: list(raw.prediksi)
      .map(obj)
      .map((p) => ({ t: str(p.t), keyakinan: (p.keyakinan === "tinggi" || p.keyakinan === "sedang" ? p.keyakinan : "rendah") as Analysis["prediksi"][number]["keyakinan"], syarat: str(p.syarat) }))
      .filter((p) => p.t && p.syarat),
    risiko: strings(raw.risiko),
    celah_data: strings(raw.celah_data),
    sentimen: raw.sentimen === "positif" || raw.sentimen === "negatif" || raw.sentimen === "netral" ? raw.sentimen : undefined,
    saham_terkait: list(raw.saham_terkait).map(obj).map((s) => ({ kode: str(s.kode).toUpperCase(), alasan: str(s.alasan) })).filter((s) => s.kode && s.alasan).slice(0, 5),
  };
}

const NUM = /\d+(?:[.,]\d+)*/g;
/** Semua bacaan yang mungkin dari satu token angka: format Indonesia (1.234,5) dan Inggris (1,234.5). */
function readings(token: string): number[] {
  return [token.replace(/\./g, "").replace(",", "."), token.replace(/,/g, "")].map(Number).filter(Number.isFinite);
}

const PROMISE = /(?<!(?:tidak|bukan|tanpa|belum) (?:ada )?)\b(?:pasti (?:akan )?(?:untung|naik|cuan|profit)|dijamin|jaminan (?:untung|keuntungan|profit)|bebas risiko)/i;

/**
 * Pemeriksaan heuristik: fakta wajib merujuk id sumber sah, angka (2 digit ke atas) harus ada di paket data,
 * janji keuntungan dibuang, dan celah data dari sistem selalu ditampilkan.
 */
export function verifyAnalysis(a: Analysis, p: Packet): { analysis: Analysis; dropped: number } {
  const known = new Set((JSON.stringify([p.facts, p.sources, p.gaps, p.asOf]).match(NUM) ?? []).flatMap(readings));
  const ids = new Set(p.sources.map((s) => s.id));
  const clean = (...texts: string[]) =>
    texts.every((t) => !PROMISE.test(t) && (t.match(NUM) ?? []).every((n) => n.replace(/\D/g, "").length < 2 || readings(n).some((x) => known.has(x))));
  let dropped = 0;
  const keep = <T>(items: T[], ok: (x: T) => boolean) => items.filter((x) => ok(x) || (dropped++, false));
  const one = (text: string, fallback: string) => (clean(text) ? text : (dropped++, fallback));

  const analysis: Analysis = {
    sentimen: a.sentimen,
    saham_terkait: keep(a.saham_terkait ?? [], (s) => clean(s.alasan)),
    judul: one(a.judul, "Analisis"),
    ringkasan: one(a.ringkasan, "Ringkasan dibuang karena tidak lolos pemeriksaan data."),
    fakta: keep(a.fakta.map((f) => ({ t: f.t, src: f.src.filter((id) => ids.has(id)) })), (f) => f.src.length > 0 && clean(f.t)),
    interpretasi: keep(a.interpretasi, (i) => clean(i.t, i.alasan)),
    prediksi: keep(a.prediksi, (x) => clean(x.t, x.syarat)),
    risiko: keep(a.risiko, (r) => clean(r)),
    celah_data: [...new Set([...p.gaps, ...keep(a.celah_data, (g) => clean(g))])],
  };
  return { analysis, dropped };
}
