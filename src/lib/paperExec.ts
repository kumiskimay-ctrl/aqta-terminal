/**
 * Model eksekusi paper trading. Semua angka di sini adalah ASUMSI yang transparan, bukan data bursa.
 * - CEX: slippage dasar + biaya partisipasi (notional terhadap volume 24 jam).
 * - DEX: dampak harga pool AMM constant-product ≈ 2·notional / likuiditas total (rumus, bukan tebakan).
 */
export interface Market { venue: "cex-spot" | "cex-perp" | "dex" | "aggregator"; perp: boolean; liquidityUsd: number | null; volumeUsd: number | null }

export const maxLeverage = (m: Market) => (m.perp ? 50 : 1);
export const canShort = (m: Market) => m.perp;

export function execCost(m: Market, notional: number): { bps: number; refuse?: string } {
  const part = (v: number | null) => (v && v > 0 ? 1000 * (notional / v) : 0); // 1% dari volume harian ≈ +10 bps
  if (m.venue === "dex") {
    const liq = m.liquidityUsd ?? 0;
    if (liq < 5_000) return { bps: 2000, refuse: `Likuiditas pool terlalu rendah ($${Math.round(liq).toLocaleString("en-US")}): tidak realistis diperdagangkan.` };
    const impact = 10_000 * ((2 * notional) / liq);
    if (impact > 1000) return { bps: 2000, refuse: `Ukuran posisi $${Math.round(notional).toLocaleString("en-US")} menggerakkan harga pool ±${(impact / 100).toFixed(0)}%. Perkecil margin.` };
    return { bps: Math.min(2000, 10 + impact) };
  }
  if (m.venue === "aggregator") {
    if (m.volumeUsd != null && m.volumeUsd < 50_000) return { bps: 2000, refuse: "Volume 24 jam terlalu kecil (< $50 ribu): harga agregator tidak bisa diperdagangkan secara realistis." };
    return { bps: Math.min(2000, 25 + part(m.volumeUsd)) };
  }
  return { bps: Math.min(2000, (m.venue === "cex-perp" ? 2 : 3) + part(m.volumeUsd)) };
}
