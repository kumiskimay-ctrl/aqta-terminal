/** Tipe bersama untuk analisis AI (dipakai server dan nanti UI). */
export interface Source {
  id: string;
  [k: string]: unknown;
}

/** Paket data yang dihitung server; LLM hanya menafsirkannya. */
export interface Packet {
  version: string | number;
  asOf: string | number;
  sources: Source[];
  facts: unknown;
  gaps: string[];
}

export interface Analysis {
  judul: string;
  ringkasan: string;
  fakta: { t: string; src: string[] }[];
  interpretasi: { t: string; alasan: string }[];
  prediksi: { t: string; keyakinan: "rendah" | "sedang" | "tinggi"; syarat: string }[];
  risiko: string[];
  celah_data: string[];
  sentimen?: "positif" | "netral" | "negatif";
  saham_terkait?: { kode: string; alasan: string }[];
}

export interface AiMeta {
  generatedAt: number;
  dataAsOf: Packet["asOf"];
  sources: Source[];
  model: string;
  cached: boolean;
  version: Packet["version"];
  /** jumlah butir yang dibuang pemeriksa */
  dropped: number;
}

export type AiResponse =
  | { ok: true; analysis: Analysis; meta: AiMeta }
  | { ok: false; code: "disabled" | "budget" | "limit" | "llm" | "format"; message: string; gaps?: string[] };
