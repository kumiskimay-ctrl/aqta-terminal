import type { BrokerRow } from "./brokerFlow";
import type { Day } from "./flow";

/**
 * IDX tidak menerbitkan broker summary per saham secara gratis. Yang tersedia: lembar beli/jual asing per saham per hari
 * (Ringkasan Saham). Dari situ dibentuk dua pelaku, ASING dan DOMESTIK, sehingga inventory, fase aliran dana, dan Broker Action
 * tetap bisa dihitung dengan data nyata. Murni, tanpa I/O.
 *
 * Domestik = seluruh volume dikurangi bagian asing di sisi yang sama (tiap transaksi punya satu pembeli dan satu penjual).
 * Nilai rupiah = lembar × harga rata-rata hari itu (nilai ÷ volume), jadi taksiran, bukan nilai transaksi asing sebenarnya.
 */
export const FOREIGN_LABEL =
  "Perkiraan dari Ringkasan Saham IDX: pelaku dibagi Asing vs Domestik, bukan per broker (IDX tidak menerbitkan data per broker per saham). Nilai = lembar × harga rata-rata harian.";

export function foreignFeed(days: Day[]): BrokerRow[] {
  const out: BrokerRow[] = [];
  for (const day of days) {
    for (const r of day.rows) {
      if (!(r.volume > 0) || !(r.value > 0)) continue;
      const fb = Math.min(Math.max(r.fBuy || 0, 0), r.volume);
      const fs = Math.min(Math.max(r.fSell || 0, 0), r.volume);
      const px = r.value / r.volume;
      const row = (b: string, t: "F" | "D", buy: number, sell: number): BrokerRow => ({ d: day.date, s: r.code, b, t, bl: buy / 100, bv: buy * px, sl: sell / 100, sv: sell * px });
      out.push(row("ASING", "F", fb, fs), row("DOMESTIK", "D", r.volume - fb, r.volume - fs));
    }
  }
  return out;
}
