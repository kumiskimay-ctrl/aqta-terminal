import type { QuantReport, StrategyId } from "@/server/quant/report";

/** Peserta laboratorium. Daftar dan syarat lulus ditetapkan SEBELUM melihat hasil; jangan dilonggarkan setelahnya. */
export const CANDIDATES: { strategy: StrategyId; coin: string; coinB?: string }[] = [
  { strategy: "tsmom", coin: "BTC" }, { strategy: "tsmom", coin: "ETH" },
  { strategy: "cvd", coin: "BTC" }, { strategy: "cvd", coin: "ETH" },
  { strategy: "carry", coin: "BTC" }, { strategy: "carry", coin: "ETH" },
  { strategy: "pairs", coin: "ETH", coinB: "BTC" },
  { strategy: "xsmom", coin: "BTC" }, { strategy: "rotation", coin: "BTC" },
];
export const COSTS = { feeBps: 25, slipBps: 5 };

export interface LabRow {
  name: string; coin: string; passed: boolean; failed: string[]; error?: string; note?: string;
  sharpe?: number; cagr?: number; mdd?: number; trades?: number; recent?: number; holdSharpe?: number;
}

/** Sharpe tahunan dari dua tahun terakhir data uji: aturan yang dulu bagus tapi sudah mati harus gugur. */
export function recentSharpe(r: number[], days = 730): number {
  const x = r.slice(-days);
  if (x.length < 180) return 0;
  const m = x.reduce((a, b) => a + b, 0) / x.length;
  const sd = Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1));
  return sd > 0 ? (m / sd) * Math.sqrt(365) : 0;
}

export function judge(rep: QuantReport, coin: string): LabRow {
  const recent = recentSharpe(rep.oosSeries?.r ?? []);
  const double = rep.ablation.find((a) => a.name === "Biaya ×2")?.sharpe ?? 0;
  const checks: [string, boolean][] = [
    ["bukti di data uji lemah", rep.verdict.level === "bukti-kuat"],
    ["bisa jadi kebetulan", (rep.dsr.dsr ?? 0) >= 0.95],
    ["parameter terlalu dipaskan", !!rep.pbo && rep.pbo.pbo <= 0.5],
    ["rugi bila biaya dobel", double > 0],
    ["tidak bekerja 2 tahun terakhir", recent > 0],
  ];
  const failed = checks.filter(([, ok]) => !ok).map(([why]) => why);
  return {
    name: rep.spec.name, coin, passed: !failed.length, failed, recent,
    note: ["xsmom", "rotation"].includes(rep.spec.id) ? "hasil bisa terlalu bagus: hanya memakai koin yang masih hidup" : undefined,
    sharpe: rep.oos?.sharpe, cagr: rep.oos?.cagr, mdd: rep.oos?.maxDrawdown, trades: rep.oos?.trades, holdSharpe: rep.buyHold?.sharpe,
  };
}
