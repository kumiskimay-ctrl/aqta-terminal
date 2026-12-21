/** Tipe bersama server dan klien untuk analisis AI. */
export interface Source {
  id: string;
  label?: string;
  /** nama sumber (dipakai analisis berita) */
  nama?: string;
  at?: number;
  url?: string;
}
/** Paket data deterministik yang dikirim ke LLM. LLM hanya boleh memakai isi paket ini. */
export interface Packet {
  feature?: string;
  /** Penanda versi data. Berubah bila data penting berubah, sehingga cache analisis otomatis diperbarui. */
  version: string | number;
  /** Waktu data sumber (ms atau teks tanggal), null bila tidak berlaku */
  asOf: number | string | null;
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
  /** hanya analisis berita */
  sentimen?: "positif" | "netral" | "negatif";
  saham_terkait?: { kode: string; alasan: string }[];
}
export interface AiMeta {
  generatedAt: number;
  dataAsOf: number | string | null;
  sources: Source[];
  model: string;
  cached: boolean;
  version: string | number;
  /** jumlah butir yang dibuang karena angkanya tidak ada di data atau melanggar aturan */
  dropped: number;
}
export type AiResponse =
  | { ok: true; analysis: Analysis; meta: AiMeta }
  | { ok: false; code: "disabled" | "limit" | "budget" | "llm" | "format" | "input" | "data"; message: string; gaps?: string[] };
