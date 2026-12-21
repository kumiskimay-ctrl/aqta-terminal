/**
 * Forensik laporan keuangan: Beneish M-Score, Altman Z, Piotroski F, dan kualitas laba.
 * Seluruhnya dihitung dari angka yang dimasukkan pengguna (satuan bebas, harus konsisten). Tidak ada data yang dikarang.
 */
export interface Year {
  sales: number;
  cogs: number;
  sga: number;
  depreciation: number;
  netIncome: number;
  cfo: number;
  ebit: number;
  receivables: number;
  currentAssets: number;
  ppe: number;
  totalAssets: number;
  currentLiabilities: number;
  longTermDebt: number;
  totalLiabilities: number;
  retainedEarnings: number;
  equity: number;
  shares: number;
}
export type YearKey = keyof Year;
export const FIELDS: [YearKey, string][] = [
  ["sales", "Pendapatan"],
  ["cogs", "Beban pokok pendapatan"],
  ["sga", "Beban umum & administrasi/penjualan"],
  ["depreciation", "Penyusutan & amortisasi"],
  ["netIncome", "Laba bersih"],
  ["cfo", "Arus kas operasi"],
  ["ebit", "EBIT (laba usaha)"],
  ["receivables", "Piutang usaha"],
  ["currentAssets", "Aset lancar"],
  ["ppe", "Aset tetap (neto)"],
  ["totalAssets", "Total aset"],
  ["currentLiabilities", "Liabilitas jangka pendek"],
  ["longTermDebt", "Utang jangka panjang"],
  ["totalLiabilities", "Total liabilitas"],
  ["retainedEarnings", "Saldo laba"],
  ["equity", "Total ekuitas"],
  ["shares", "Jumlah saham beredar"],
];

export interface Flag {
  level: "ok" | "warn" | "bad";
  text: string;
}

const div = (a: number, b: number): number => {
  if (!Number.isFinite(a) || !Number.isFinite(b) || b === 0) throw new Error("Pembagi nol atau input tidak valid.");
  return a / b;
};

export function validateYear(y: Year, label: string): string | null {
  for (const [k, name] of FIELDS) if (!Number.isFinite(y[k])) return `${label}: "${name}" belum diisi dengan angka.`;
  if (y.sales <= 0) return `${label}: pendapatan harus positif.`;
  if (y.totalAssets <= 0) return `${label}: total aset harus positif.`;
  if (y.totalLiabilities <= 0) return `${label}: total liabilitas harus positif.`;
  if (y.currentLiabilities <= 0) return `${label}: liabilitas jangka pendek harus positif.`;
  if (y.shares <= 0) return `${label}: jumlah saham harus positif.`;
  return null;
}

export interface Beneish {
  m: number;
  parts: Record<"DSRI" | "GMI" | "AQI" | "SGI" | "DEPI" | "SGAI" | "LVGI" | "TATA", number>;
  verdict: "Risiko manipulasi tinggi" | "Di bawah ambang";
  flags: Flag[];
}
/** Beneish (1999) 8 variabel. Ambang -1,78 (umum dipakai; ambang -2,22 lebih ketat). */
export function beneish(t: Year, p: Year): Beneish {
  const gm = (y: Year) => (y.sales - y.cogs) / y.sales;
  const parts = {
    DSRI: div(t.receivables / t.sales, p.receivables / p.sales),
    GMI: div(gm(p), gm(t)),
    AQI: div(1 - (t.currentAssets + t.ppe) / t.totalAssets, 1 - (p.currentAssets + p.ppe) / p.totalAssets),
    SGI: div(t.sales, p.sales),
    DEPI: div(p.depreciation / (p.depreciation + p.ppe), t.depreciation / (t.depreciation + t.ppe)),
    SGAI: div(t.sga / t.sales, p.sga / p.sales),
    LVGI: div((t.currentLiabilities + t.longTermDebt) / t.totalAssets, (p.currentLiabilities + p.longTermDebt) / p.totalAssets),
    TATA: (t.netIncome - t.cfo) / t.totalAssets,
  };
  const m = -4.84 + 0.92 * parts.DSRI + 0.528 * parts.GMI + 0.404 * parts.AQI + 0.892 * parts.SGI + 0.115 * parts.DEPI - 0.172 * parts.SGAI + 4.679 * parts.TATA - 0.327 * parts.LVGI;
  const flags: Flag[] = [];
  if (parts.DSRI > 1.3) flags.push({ level: "warn", text: `Piutang tumbuh jauh lebih cepat dari pendapatan (DSRI ${parts.DSRI.toFixed(2)}).` });
  if (parts.GMI > 1.1) flags.push({ level: "warn", text: `Margin kotor memburuk (GMI ${parts.GMI.toFixed(2)}).` });
  if (parts.AQI > 1.2) flags.push({ level: "warn", text: `Porsi aset non-produktif naik (AQI ${parts.AQI.toFixed(2)}).` });
  if (parts.TATA > 0.05) flags.push({ level: "bad", text: `Laba jauh melebihi arus kas operasi (TATA ${(parts.TATA * 100).toFixed(1)}% dari aset).` });
  if (parts.SGI > 1.5) flags.push({ level: "warn", text: `Pendapatan tumbuh sangat cepat (SGI ${parts.SGI.toFixed(2)}); pertumbuhan tinggi menaikkan tekanan manipulasi.` });
  return { m, parts, verdict: m > -1.78 ? "Risiko manipulasi tinggi" : "Di bawah ambang", flags };
}

export interface Altman {
  zPrime2: number;
  zone2: "Aman" | "Abu-abu" | "Distress";
  z: number | null;
  zone: "Aman" | "Abu-abu" | "Distress" | null;
}
/**
 * Z'' (emerging/non-manufaktur): 6,56 X1 + 3,26 X2 + 6,72 X3 + 1,05 X4 (X4 = ekuitas buku/total liabilitas). Zona: >2,6 aman, 1,1-2,6 abu-abu, <1,1 distress.
 * Z asli (manufaktur publik) hanya dihitung bila kapitalisasi pasar diberikan. Zona: >2,99, 1,81-2,99, <1,81.
 */
export function altman(t: Year, marketCap?: number): Altman {
  const x1 = (t.currentAssets - t.currentLiabilities) / t.totalAssets;
  const x2 = t.retainedEarnings / t.totalAssets;
  const x3 = t.ebit / t.totalAssets;
  const zPrime2 = 6.56 * x1 + 3.26 * x2 + 6.72 * x3 + 1.05 * (t.equity / t.totalLiabilities);
  const zone2 = zPrime2 > 2.6 ? "Aman" : zPrime2 >= 1.1 ? "Abu-abu" : "Distress";
  if (marketCap == null || !(marketCap > 0)) return { zPrime2, zone2, z: null, zone: null };
  const z = 1.2 * x1 + 1.4 * x2 + 3.3 * x3 + 0.6 * (marketCap / t.totalLiabilities) + 1.0 * (t.sales / t.totalAssets);
  return { zPrime2, zone2, z, zone: z > 2.99 ? "Aman" : z >= 1.81 ? "Abu-abu" : "Distress" };
}

export interface Piotroski {
  score: number;
  signals: { name: string; pass: boolean }[];
  verdict: "Kuat" | "Sedang" | "Lemah";
}
export function piotroski(t: Year, p: Year): Piotroski {
  const roa = (y: Year) => y.netIncome / y.totalAssets;
  const lev = (y: Year) => y.longTermDebt / y.totalAssets;
  const cr = (y: Year) => (y.currentAssets / y.currentLiabilities);
  const gm = (y: Year) => (y.sales - y.cogs) / y.sales;
  const at = (y: Year) => y.sales / y.totalAssets;
  const signals = [
    { name: "ROA positif", pass: roa(t) > 0 },
    { name: "Arus kas operasi positif", pass: t.cfo > 0 },
    { name: "ROA naik dibanding tahun lalu", pass: roa(t) > roa(p) },
    { name: "Arus kas operasi > laba bersih (akrual rendah)", pass: t.cfo > t.netIncome },
    { name: "Rasio utang jangka panjang turun", pass: lev(t) < lev(p) },
    { name: "Rasio lancar naik", pass: cr(t) > cr(p) },
    { name: "Tidak ada penerbitan saham baru", pass: t.shares <= p.shares },
    { name: "Margin kotor naik", pass: gm(t) > gm(p) },
    { name: "Perputaran aset naik", pass: at(t) > at(p) },
  ];
  const score = signals.filter((s) => s.pass).length;
  return { score, signals, verdict: score >= 8 ? "Kuat" : score >= 5 ? "Sedang" : "Lemah" };
}

export function earningsQuality(t: Year) {
  const cfoToNi = t.netIncome !== 0 ? t.cfo / t.netIncome : null;
  const accruals = (t.netIncome - t.cfo) / t.totalAssets;
  return { cfoToNi, accruals };
}

export function analyze(t: Year, p: Year, marketCap?: number) {
  const e1 = validateYear(t, "Tahun terbaru");
  if (e1) throw new Error(e1);
  const e2 = validateYear(p, "Tahun sebelumnya");
  if (e2) throw new Error(e2);
  return { beneish: beneish(t, p), altman: altman(t, marketCap), piotroski: piotroski(t, p), quality: earningsQuality(t) };
}

/** Data fiktif untuk mencoba alat; bukan data emiten mana pun. */
export const SAMPLE: { t: Year; p: Year } = {
  p: { sales: 1000, cogs: 600, sga: 150, depreciation: 50, netIncome: 120, cfo: 130, ebit: 190, receivables: 150, currentAssets: 500, ppe: 600, totalAssets: 1500, currentLiabilities: 300, longTermDebt: 300, totalLiabilities: 700, retainedEarnings: 400, equity: 800, shares: 100 },
  t: { sales: 1150, cogs: 680, sga: 165, depreciation: 55, netIncome: 140, cfo: 150, ebit: 220, receivables: 170, currentAssets: 560, ppe: 640, totalAssets: 1650, currentLiabilities: 320, longTermDebt: 280, totalLiabilities: 720, retainedEarnings: 520, equity: 930, shares: 100 },
};
