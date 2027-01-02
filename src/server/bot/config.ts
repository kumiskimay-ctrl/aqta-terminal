/** Pengaturan bot. Batas keras di bawah tidak bisa dilampaui lewat tombol pengaturan. */
export interface Config {
  capital: number;          // modal yang dikelola bot (USDT)
  riskPerTrade: number;     // bagian ekuitas yang hilang bila stop kena (tanpa lompatan harga)
  maxDrawdown: number;
  dailyLossLimit: number;
  compounding: boolean;     // false: ukuran posisi tidak ikut membesar bersama keuntungan
  allowShort: boolean;      // hanya latihan; bursa spot tidak bisa short
  universe: number;         // jumlah koin teramai yang boleh dipilih
  maxPositions: number;
  maxPosition: number;      // nilai satu posisi / ekuitas
  cashReserve: number;
  lookbacks: number[];
  atrWindow: number;
  stopAtr: number;
  takeProfitR: number;      // jual separuh saat untung sebesar sekian kali risiko awal
  trailAtr: number;
  feeRate: number;          // per sisi, termasuk pajak
  slippage: number;
  fundingPerDay: number;    // hanya posisi short
  minNotional: number;
  maxParticipation: number; // nilai order maksimal sebagai porsi volume rata-rata satu lilin
  market: "spot" | "futures";
  maxLeverage: number;      // batas keras leverage futures
  maxGross: number;         // total nilai posisi futures maksimal terhadap saldo
  maxPortfolioRisk: number; // risiko gabungan semua posisi (memperhitungkan korelasi)
  marginReserve: number;    // porsi saldo yang tidak boleh jadi margin
  liqBuffer: number;        // jarak likuidasi minimal, kelipatan jarak stop
  barsPerYear: number;      // untuk menyetahunkan volatilitas
}
export const DEFAULT_CONFIG: Config = {
  capital: 1000, riskPerTrade: 0.01, maxDrawdown: 0.15, dailyLossLimit: 0.03, compounding: true, allowShort: false,
  universe: 15, maxPositions: 5, maxPosition: 0.25, cashReserve: 0.1, lookbacks: [7, 21, 84], atrWindow: 14,
  stopAtr: 2.5, takeProfitR: 2, trailAtr: 3, feeRate: 0.0025, slippage: 0.001, fundingPerDay: 0.0003, minNotional: 10, maxParticipation: 0.01,
  market: "spot", maxLeverage: 2, maxGross: 1, maxPortfolioRisk: 0.02, marginReserve: 0.3, liqBuffer: 3, barsPerYear: 365 * 24,
};
export const LIMITS = { capital: [50, 1_000_000], riskPerTrade: [0.001, 0.01], maxDrawdown: [0.05, 0.15], dailyLossLimit: [0.01, 0.03], maxLeverage: [1, 3] } as const;

/** Kecepatan keputusan = panjang lilin. testDays 0 = seluruh riwayat. */
export const TIMEFRAMES = {
  "15m": { ms: 900_000, label: "15 menit", testDays: 366 },
  "1h": { ms: 3_600_000, label: "1 jam", testDays: 730 },
  "4h": { ms: 14_400_000, label: "4 jam", testDays: 1460 },
  "1d": { ms: 86_400_000, label: "1 hari", testDays: 0 },
} as const;
export type Tf = keyof typeof TIMEFRAMES;
export const isTf = (v: unknown): v is Tf => typeof v === "string" && Object.hasOwn(TIMEFRAMES, v);

/** Koin yang boleh ditradingkan. BTC+ETH = dasar yang bisa diuji tanpa bias penyintas. */
export const MAJORS = ["BTC", "ETH"];
export type Universe = "majors" | "all";

/** Pengaturan yang boleh diubah pemilik dari halaman bot. */
export interface Control {
  running: boolean;        // false: tidak membuka posisi baru (posisi lama tetap dijaga)
  emergency: boolean;      // true: tutup semua dan berhenti
  capital: number;
  riskPerTrade: number;
  maxDrawdown: number;
  dailyLossLimit: number;
  compounding: boolean;
  resetAt: number;         // ulang modal latihan
  scanAt: number;          // minta pindai ulang pasar sekarang
  tf: Tf;                  // jumlah transaksi tidak dibatasi; ini seberapa sering diputuskan
  universe: Universe;      // "all" hanya untuk latihan
  futures: boolean;        // latihan futures (long/short) berjalan di samping latihan spot
  futuresScan: Universe;   // "all" = seluruh kontrak USDT-M dipindai; "majors" = BTC dan ETH
  maxLeverage: number;
}
export const DEFAULT_CONTROL: Control = { running: true, emergency: false, capital: 1000, riskPerTrade: 0.01, maxDrawdown: 0.15, dailyLossLimit: 0.03, compounding: true, resetAt: 0, scanAt: 0, tf: "1h", universe: "all", futures: true, futuresScan: "all", maxLeverage: 2 };

export function sanitizeControl(raw: unknown): Control {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const num = (k: keyof typeof LIMITS) => {
    const v = Number(r[k]);
    return Number.isFinite(v) && v > 0 ? Math.min(LIMITS[k][1], Math.max(LIMITS[k][0], v)) : DEFAULT_CONTROL[k];
  };
  return {
    running: r.running !== false, emergency: r.emergency === true, compounding: r.compounding !== false, resetAt: Number(r.resetAt) || 0, scanAt: Number(r.scanAt) || 0, tf: isTf(r.tf) ? r.tf : DEFAULT_CONTROL.tf, universe: r.universe === "majors" ? "majors" : "all", futures: r.futures !== false && r.futures !== "0", futuresScan: r.futuresScan === "majors" ? "majors" : "all", maxLeverage: Math.floor(num("maxLeverage")),
    capital: num("capital"), riskPerTrade: num("riskPerTrade"), maxDrawdown: num("maxDrawdown"), dailyLossLimit: num("dailyLossLimit"),
  };
}
export const toConfig = (c: Control, allowShort = false): Config => ({
  ...DEFAULT_CONFIG, capital: c.capital, riskPerTrade: c.riskPerTrade, maxDrawdown: c.maxDrawdown,
  dailyLossLimit: c.dailyLossLimit, compounding: c.compounding, allowShort, maxLeverage: c.maxLeverage,
  universe: c.universe === "all" ? 10_000 : DEFAULT_CONFIG.universe, // "all" = semua koin yang datanya diambil
  barsPerYear: (365 * 86_400_000) / TIMEFRAMES[c.tf].ms,
});
/** Futures: long dan short, margin terisolasi. Hanya untuk latihan dan testnet. */
export const futuresConfig = (c: Control): Config => ({ ...toConfig(c, true), market: "futures", feeRate: 0.0005 }); // biaya taker futures jauh lebih kecil daripada spot
