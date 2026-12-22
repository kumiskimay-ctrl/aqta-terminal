/**
 * Simulasi skenario "bagaimana jika": dampak guncangan kurs, suku bunga, harga komoditas, dan volume terhadap laba.
 * Orde pertama dan linear. Hasilnya bergantung pada eksposur yang Anda isi; bukan prakiraan.
 */
export interface Base { rev: number; op: number; ni: number; debt: number }
export interface Exposure {
  usdRev: number;      // porsi pendapatan berbasis USD, 0..1
  usdCost: number;     // porsi biaya berbasis USD
  usdDebt: number;     // porsi utang dalam USD
  floatDebt: number;   // porsi utang bunga mengambang
  commRev: number;     // elastisitas pendapatan terhadap harga komoditas (1 = ikut penuh)
  commCost: number;    // elastisitas biaya terhadap harga komoditas
}
export interface Shock { fx: number; rateBps: number; comm: number; volume: number } // fx, comm, volume dalam persen
export interface Assume { tax: number; debtRate: number; variableCost: number }
export const DEFAULT_ASSUME: Assume = { tax: 0.22, debtRate: 0.08, variableCost: 0.7 };
export const ZERO_EXPOSURE: Exposure = { usdRev: 0, usdCost: 0, usdDebt: 0, floatDebt: 0, commRev: 0, commCost: 0 };
export const NO_SHOCK: Shock = { fx: 0, rateBps: 0, comm: 0, volume: 0 };
export const PRESETS: Record<string, { label: string; e: Exposure }> = {
  netral: { label: "Netral (isi sendiri)", e: ZERO_EXPOSURE },
  eksportir: { label: "Eksportir komoditas", e: { usdRev: 0.85, usdCost: 0.25, usdDebt: 0.4, floatDebt: 0.3, commRev: 1, commCost: 0.15 } },
  importir: { label: "Pengolah bahan baku impor", e: { usdRev: 0.05, usdCost: 0.55, usdDebt: 0.15, floatDebt: 0.4, commRev: 0, commCost: 0.3 } },
  domestik: { label: "Konsumen domestik", e: { usdRev: 0, usdCost: 0.15, usdDebt: 0.05, floatDebt: 0.4, commRev: 0, commCost: 0.1 } },
  properti: { label: "Properti / utang bunga besar", e: { usdRev: 0, usdCost: 0.1, usdDebt: 0.1, floatDebt: 0.7, commRev: 0, commCost: 0 } },
};
export interface Result {
  rev1: number; op1: number; dRev: number; dOp: number; dInterest: number; dNi: number; dNiPct: number | null; revaluation: number; ni1: number;
}
export function simulate(b: Base, e: Exposure, s: Shock, a: Assume = DEFAULT_ASSUME): Result {
  const fx = s.fx / 100, cm = s.comm / 100, vol = s.volume / 100;
  const cost = b.rev - b.op;
  const rev1 = b.rev * (1 + vol + e.commRev * cm + e.usdRev * fx);
  const cost1 = cost * (1 + a.variableCost * vol + e.usdCost * fx + e.commCost * cm);
  const op1 = rev1 - cost1;
  const interest0 = b.debt * a.debtRate;
  const interest1 = b.debt * (a.debtRate + (e.floatDebt * s.rateBps) / 10000) * (1 + e.usdDebt * fx);
  const dInterest = interest1 - interest0;
  const dNi = (op1 - b.op - dInterest) * (1 - a.tax);
  const revaluation = -b.debt * e.usdDebt * fx * (1 - a.tax);
  return { rev1, op1, dRev: rev1 - b.rev, dOp: op1 - b.op, dInterest, dNi, dNiPct: b.ni > 0 ? dNi / b.ni : null, revaluation, ni1: b.ni + dNi };
}
/** Kontribusi tiap guncangan sendiri-sendiri (tornado). Tidak selalu berjumlah persis dengan gabungan karena efek silang. */
export function tornado(b: Base, e: Exposure, s: Shock, a: Assume = DEFAULT_ASSUME) {
  return ([["Kurs USD/IDR", { ...NO_SHOCK, fx: s.fx }], ["Suku bunga", { ...NO_SHOCK, rateBps: s.rateBps }], ["Harga komoditas", { ...NO_SHOCK, comm: s.comm }], ["Volume permintaan", { ...NO_SHOCK, volume: s.volume }]] as [string, Shock][])
    .map(([name, sh]) => ({ name, dNi: simulate(b, e, sh, a).dNi }));
}
/** TTM dari kuartalan: jumlah 4 kuartal terakhir untuk aliran, nilai terakhir untuk utang. */
export function baseFromRows(rowsIn: { date: string; v: Partial<Record<"rev" | "op" | "ni" | "debt", number>> }[]): Base | null {
  const rows = [...rowsIn].sort((x, y) => x.date.localeCompare(y.date));
  if (rows.length < 4) return null;
  const w = rows.slice(-4);
  const sum = (k: "rev" | "op" | "ni") => (w.every((r) => Number.isFinite(r.v[k])) ? w.reduce((s, r) => s + (r.v[k] as number), 0) : null);
  const rev = sum("rev"), op = sum("op"), ni = sum("ni");
  if (rev == null || op == null || ni == null || rev <= 0) return null;
  const debt = rows[rows.length - 1].v.debt;
  return { rev, op, ni, debt: Number.isFinite(debt) ? (debt as number) : 0 };
}
