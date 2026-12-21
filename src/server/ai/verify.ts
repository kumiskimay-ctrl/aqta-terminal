import type { Analysis, Packet } from "@/lib/ai/types";

/** Pemeriksa keluaran LLM: bentuk JSON, rujukan sumber, angka yang tidak ada di data, dan janji keuntungan. */

const PROMISE = /\b(pasti (untung|naik|cuan)|dijamin|guarantee[d]?|risk[- ]?free|bebas risiko|tanpa risiko|profit (pasti|dijamin)|wajib (beli|jual))\b/i;

const digitsOf = (s: string): string[] => [...s.matchAll(/\d[\d.,]*/g)].map((m) => m[0].replace(/\D/g, "").replace(/^0+(?=\d)/, "")).filter(Boolean);

/** Kumpulan angka (hanya digit) yang sah: seluruh isi paket data dan label sumber. */
export function corpusOf(p: Packet): Set<string> {
  const set = new Set<string>();
  const add = (s: string) => digitsOf(s).forEach((d) => set.add(d));
  add(JSON.stringify(p.facts));
  p.sources.forEach((s) => add(`${s.label} ${s.at ?? ""}`));
  p.gaps.forEach(add);
  return set;
}

/** Angka dengan 2 digit atau lebih harus ada di data (persis, atau sebagai pembulatan awalan dari angka data). */
export function numbersOk(text: string, corpus: Set<string>): boolean {
  for (const d of digitsOf(text)) {
    if (d.length < 2) continue;
    if (corpus.has(d)) continue;
    let hit = false;
    for (const c of corpus) if (c.length > d.length && c.startsWith(d)) { hit = true; break; }
    if (!hit) return false;
  }
  return true;
}

const str = (v: unknown, max = 600): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export function parseAnalysis(text: string): Analysis | null {
  const a = text.indexOf("{");
  const b = text.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  let o: Record<string, unknown>;
  try {
    o = JSON.parse(text.slice(a, b + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
  const rec = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
  const lvl = (v: unknown): "rendah" | "sedang" | "tinggi" => (v === "tinggi" || v === "sedang" ? v : "rendah");
  const out: Analysis = {
    judul: str(o.judul, 140),
    ringkasan: str(o.ringkasan, 1500),
    fakta: arr(o.fakta).map((x) => ({ t: str(rec(x).t), src: arr(rec(x).src).map((s) => str(s, 60)).filter(Boolean) })).filter((x) => x.t),
    interpretasi: arr(o.interpretasi).map((x) => ({ t: str(rec(x).t), alasan: str(rec(x).alasan) })).filter((x) => x.t),
    prediksi: arr(o.prediksi).map((x) => ({ t: str(rec(x).t), keyakinan: lvl(rec(x).keyakinan), syarat: str(rec(x).syarat) })).filter((x) => x.t),
    risiko: arr(o.risiko).map((x) => str(x)).filter(Boolean),
    celah_data: arr(o.celah_data).map((x) => str(x)).filter(Boolean),
  };
  return out.ringkasan || out.fakta.length ? out : null;
}

/**
 * Buang butir yang: (a) fakta tanpa sumber sah, (b) mengandung angka yang tidak ada di paket data, (c) berisi janji keuntungan.
 * Celah data dari paket selalu ditambahkan agar keterbatasan tidak bisa disembunyikan oleh model.
 */
export function verifyAnalysis(a: Analysis, p: Packet): { analysis: Analysis; dropped: number } {
  const corpus = corpusOf(p);
  const ids = new Set(p.sources.map((s) => s.id));
  let dropped = 0;
  const clean = (...texts: string[]) => texts.every((t) => numbersOk(t, corpus) && !PROMISE.test(t));
  const keep = <T,>(list: T[], ok: (x: T) => boolean) => list.filter((x) => (ok(x) ? true : (dropped++, false)));

  const out: Analysis = {
    judul: PROMISE.test(a.judul) ? "Analisis" : a.judul,
    ringkasan: clean(a.ringkasan) ? a.ringkasan : ((dropped++, "Ringkasan dibuang karena memuat angka yang tidak ada di data atau janji keuntungan. Lihat fakta di bawah.")),
    fakta: keep(a.fakta, (f) => f.src.length > 0 && f.src.every((s) => ids.has(s)) && clean(f.t)),
    interpretasi: keep(a.interpretasi, (i) => clean(i.t, i.alasan) && i.alasan.length > 0),
    prediksi: keep(a.prediksi, (x) => clean(x.t, x.syarat)),
    risiko: keep(a.risiko, (r) => clean(r)),
    celah_data: [...new Set([...p.gaps, ...a.celah_data.filter((g) => !PROMISE.test(g))])],
  };
  return { analysis: out, dropped };
}
