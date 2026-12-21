/** Hitungan valuasi deterministik. Tidak ada data yang dikarang: semua angka berasal dari input pemanggil. */

export interface DcfInput {
  /** Arus kas bebas tahun berjalan (Rp, satuan bebas tapi konsisten) */
  fcf0: number;
  /** Pertumbuhan FCF per tahun selama masa proyeksi (desimal, 0.1 = 10%) */
  growth: number;
  years: number;
  /** Pertumbuhan jangka panjang setelah masa proyeksi */
  terminalGrowth: number;
  /** Biaya modal (WACC), desimal */
  wacc: number;
  /** Utang bersih = utang - kas (boleh negatif) */
  netDebt: number;
  shares: number;
}
export interface DcfResult {
  ev: number;
  equity: number;
  perShare: number;
  pvExplicit: number;
  pvTerminal: number;
  /** Porsi nilai terminal dari EV; di atas 75% berarti hasil sangat bergantung asumsi jangka panjang */
  terminalShare: number;
}

export function validateDcf(i: DcfInput): string | null {
  if (![i.fcf0, i.growth, i.years, i.terminalGrowth, i.wacc, i.netDebt, i.shares].every(Number.isFinite)) return "Semua kolom harus berupa angka.";
  if (i.years < 1 || i.years > 30 || !Number.isInteger(i.years)) return "Masa proyeksi harus bilangan bulat 1–30 tahun.";
  if (i.shares <= 0) return "Jumlah saham harus lebih dari 0.";
  if (i.wacc <= i.terminalGrowth) return "WACC harus lebih besar dari pertumbuhan terminal.";
  if (i.wacc <= 0) return "WACC harus positif.";
  return null;
}

export function dcf(i: DcfInput): DcfResult {
  const err = validateDcf(i);
  if (err) throw new Error(err);
  let pvExplicit = 0;
  let f = i.fcf0;
  for (let t = 1; t <= i.years; t++) {
    f *= 1 + i.growth;
    pvExplicit += f / (1 + i.wacc) ** t;
  }
  const terminal = (f * (1 + i.terminalGrowth)) / (i.wacc - i.terminalGrowth);
  const pvTerminal = terminal / (1 + i.wacc) ** i.years;
  const ev = pvExplicit + pvTerminal;
  const equity = ev - i.netDebt;
  return { ev, equity, perShare: equity / i.shares, pvExplicit, pvTerminal, terminalShare: ev !== 0 ? pvTerminal / ev : 0 };
}

/** Reverse DCF: pertumbuhan FCF per tahun yang dibutuhkan agar nilai wajar sama dengan harga pasar. Bisection. */
export function reverseDcf(i: Omit<DcfInput, "growth">, price: number): { growth: number | null; note: string } {
  if (!(price > 0)) return { growth: null, note: "Harga pasar harus positif." };
  const f = (g: number) => dcf({ ...i, growth: g }).perShare - price;
  let lo = -0.5;
  let hi = 1.5;
  if (f(lo) > 0) return { growth: null, note: "Harga pasar lebih rendah dari nilai DCF bahkan pada penurunan 50% per tahun; asumsi lain (WACC, FCF) perlu ditinjau." };
  if (f(hi) < 0) return { growth: null, note: "Harga pasar membutuhkan pertumbuhan di atas 150% per tahun; tidak realistis dengan asumsi ini." };
  for (let n = 0; n < 200; n++) {
    const mid = (lo + hi) / 2;
    if (f(mid) < 0) lo = mid;
    else hi = mid;
  }
  return { growth: (lo + hi) / 2, note: "ok" };
}

export const fairByPer = (eps: number, targetPer: number): number => eps * targetPer;
export const fairByPbv = (bvps: number, targetPbv: number): number => bvps * targetPbv;
export function fairByEvEbitda(ebitda: number, multiple: number, netDebt: number, shares: number): number {
  if (shares <= 0) throw new Error("Jumlah saham harus lebih dari 0.");
  return (ebitda * multiple - netDebt) / shares;
}

/** Selisih nilai wajar terhadap harga. Positif = harga di bawah nilai wajar (margin of safety). */
export const upside = (fair: number, price: number): number | null => (price > 0 ? fair / price - 1 : null);

export interface Scenario {
  name: "Bear" | "Base" | "Bull";
  growth: number;
  wacc: number;
  terminalGrowth: number;
}
export function scenarios(base: DcfInput, sc: Scenario[], price: number) {
  return sc.map((s) => {
    const r = dcf({ ...base, growth: s.growth, wacc: s.wacc, terminalGrowth: s.terminalGrowth });
    return { ...s, perShare: r.perShare, upside: upside(r.perShare, price), terminalShare: r.terminalShare };
  });
}
