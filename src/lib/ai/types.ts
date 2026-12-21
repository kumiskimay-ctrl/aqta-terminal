/** Tipe bersama server dan klien untuk analisis AI. */
export interface Source {
  id: string;
  label: string;
  at?: number;
  url?: string;
}
/** Paket data deterministik yang dikirim ke LLM. LLM hanya boleh memakai isi paket ini. */
export interface Packet {
  feature: string;
  /** Penanda versi data. Berubah bila data penting berubah, sehingga cache analisis otomatis diperbarui. */
  version: string;
  /** Waktu data sumber (ms), null bila tidak berlaku */
  asOf: number | null;
  sources: Source[];
  facts: Record<string, unknown>;
  gaps: string[];
}
export interface Analysis {
  judul: string;
  ringkasan: string;
  /** Fakta: dikutip dari paket data dengan id sumber */
  fakta: { t: string; src: string[] }[];
  /** Interpretasi: penalaran dari fakta, dengan alasan */
  interpretasi: { t: string; alasan: string }[];
  /** Prediksi: spekulatif, dengan keyakinan dan syarat */
  prediksi: { t: string; keyakinan: "rendah" | "sedang" | "tinggi"; syarat: string }[];
  risiko: string[];
  celah_data: string[];
}
export interface AiMeta {
  generatedAt: number;
  dataAsOf: number | null;
  sources: Source[];
  model: string;
  cached: boolean;
  version: string;
  /** jumlah butir yang dibuang karena angkanya tidak ada di data atau melanggar aturan */
  dropped: number;
}
export type AiResponse =
  | { ok: true; analysis: Analysis; meta: AiMeta }
  | { ok: false; code: "disabled" | "limit" | "budget" | "llm" | "format" | "input" | "data"; message: string; gaps?: string[] };
