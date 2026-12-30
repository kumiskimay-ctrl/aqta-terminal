/**
 * Sinyal terpadu kripto: satu jawaban per koin (hasil verdict terpadu = teknikal + quant + keadaan sekitar).
 * Semua layar (kartu satu koin, papan sinyal, scanner, tabel quant, rencana trading) membaca nilai yang sama.
 * Murni, tanpa efek samping.
 */
import type { Consensus, Dir, Grade, Status } from "./consensus";

export interface UnifiedRow {
  coin: string;
  final: Dir;
  /** arah condong bila belum searah (bukan rekomendasi) */
  lean: Dir;
  status: Status;
  grade: Grade;
  confidence: number | null;
  headline: string;
  price: number | null;
  at: number;
}

export function toUnifiedRow(coin: string, price: number | null, at: number, c: Consensus): UnifiedRow {
  return { coin, final: c.final, lean: c.lean, status: c.status, grade: c.grade, confidence: c.confidence, headline: c.headline, price, at };
}

/** Arah yang dibawa sinyal rencana trading: hanya "beli" yang dihitung LONG, hanya "jual" yang dihitung SHORT. */
export function planDir(id: string): Dir {
  return id === "beli" || id === "beli-kecil" ? "LONG" : id === "jual" ? "SHORT" : "WAIT";
}

/**
 * Apakah sinyal grafik/rencana bertabrakan dengan verdict terpadu? Bertabrakan bila rencana menyuruh beli padahal verdict bukan LONG,
 * atau rencana menyuruh jual/hindari padahal verdict LONG. Rencana "tunggu" tidak pernah bertabrakan.
 */
export function clashesWithUnified(unified: Dir | null | undefined, planSignalId: string | null | undefined): boolean {
  if (!unified || !planSignalId) return false;
  if (planSignalId === "beli" || planSignalId === "beli-kecil") return unified !== "LONG";
  if (planSignalId === "jual" || planSignalId === "hindari") return unified === "LONG";
  return false;
}

/** Urutan tampil: LONG/SHORT dengan bukti kuat dulu, WAIT terakhir. Dipakai untuk mengurutkan tabel. */
export function unifiedRank(r: Pick<UnifiedRow, "final" | "grade" | "confidence"> | undefined | null): number {
  if (!r) return -1;
  const g = { kuat: 3, sedang: 2, lemah: 1, "tidak-ada": 0 }[r.grade] ?? 0;
  return (r.final === "WAIT" ? 0 : 100) + g * 10 + (r.confidence ?? 0) / 10;
}
