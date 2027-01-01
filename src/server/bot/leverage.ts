/**
 * Mesin leverage untuk futures. Murni (tanpa I/O).
 * Urutan: ukuran dihitung dari RISIKO dulu, baru dicari leverage sekecil mungkin yang muat di margin dan masih jauh dari likuidasi.
 * Margin selalu terisolasi. Tidak ada martingale: posisi yang ada tidak pernah ditambah, ukuran tidak naik sesudah rugi.
 */
export interface Tier { cap: number; mmr: number; maxLev: number }
/** perkiraan hati-hati bila tingkatan bursa tidak diketahui (BTC/ETH tingkat pertama sebenarnya sekitar 0,4-0,5%) */
export const DEFAULT_TIERS: Tier[] = [{ cap: Infinity, mmr: 0.01, maxLev: 20 }];
export type Side = 1 | -1;

export interface PlanInput {
  side: Side; price: number; stopDist: number; equity: number;
  riskPerTrade: number; riskScale: number; maxPosition: number; maxLeverage: number;
  maxGross: number; maxPortfolioRisk: number; marginReserve: number; liqBuffer: number;
  annualVol: number; minNotional: number; liquidity: number;
  /** posisi yang sudah terbuka: arah, rupiah risiko di stop, nilai, margin, korelasi dengan koin baru */
  open: { side: Side; risk: number; notional: number; margin: number; rho: number }[];
  tiers?: Tier[];
}
export type Plan = { ok: true; qty: number; leverage: number; margin: number; liq: number; risk: number; mmr: number } | { ok: false; reason: string };

export const liqPrice = (side: Side, entry: number, leverage: number, mmr: number) =>
  side > 0 ? Math.max(0, (entry * (1 - 1 / leverage)) / (1 - mmr)) : (entry * (1 + 1 / leverage)) / (1 + mmr);

export const tierFor = (tiers: Tier[], notional: number) => tiers.find((t) => notional <= t.cap) ?? tiers[tiers.length - 1];

export function planTrade(i: PlanInput): Plan {
  const no = (reason: string): Plan => ({ ok: false, reason });
  const stop = i.stopDist / i.price;
  if (!(i.equity > 0) || !(stop > 0) || stop >= 1) return no("data tidak layak");
  let risk = i.equity * i.riskPerTrade * i.riskScale;
  // risiko gabungan: posisi searah yang berkorelasi dihitung bersama, posisi berlawanan saling mengurangi
  const limit = i.equity * i.maxPortfolioRisk;
  const b = i.open.reduce((a, p) => a + p.rho * p.side * i.side * p.risk, 0);
  const held = i.open.reduce((a, p, k) => a + p.risk ** 2 + i.open.slice(k + 1).reduce((s, q) => s + 2 * Math.min(p.rho, q.rho) * p.side * q.side * p.risk * q.risk, 0), 0);
  const disc = b * b - held + limit * limit;
  if (disc <= 0) return no("risiko portofolio penuh");
  risk = Math.min(risk, -b + Math.sqrt(disc));
  if (!(risk > 0)) return no("risiko portofolio penuh");
  const gross = i.open.reduce((a, p) => a + p.notional, 0);
  let notional = Math.min(risk / stop, i.equity * i.maxPosition, i.equity * i.maxGross - gross, i.liquidity);
  if (!(notional >= i.minNotional)) return no("nilai terlalu kecil atau batas paparan tercapai");

  const tiers = i.tiers ?? DEFAULT_TIERS, tier = tierFor(tiers, notional);
  // pasar makin bergejolak, leverage yang diizinkan makin kecil
  const volCap = i.annualVol > 0 ? Math.max(1, Math.floor(1 / i.annualVol)) : 1;
  let safe = Math.min(Math.floor(i.maxLeverage), tier.maxLev, volCap);
  // jarak ke likuidasi harus beberapa kali jarak stop
  const room = (l: number) => Math.abs(i.price - liqPrice(i.side, i.price, l, tier.mmr)) / i.price;
  while (safe >= 1 && room(safe) < i.liqBuffer * stop) safe--;
  if (safe < 1) return no("jarak ke likuidasi tidak aman");

  const free = i.equity * (1 - i.marginReserve) - i.open.reduce((a, p) => a + p.margin, 0);
  if (!(free > 0)) return no("margin cadangan habis dipakai");
  const leverage = Math.min(safe, Math.max(1, Math.ceil(notional / free)));
  notional = Math.min(notional, free * leverage);
  if (!(notional >= i.minNotional)) return no("margin tidak cukup");
  return { ok: true, qty: notional / i.price, leverage, margin: notional / leverage, liq: liqPrice(i.side, i.price, leverage, tier.mmr), risk: notional * stop, mmr: tier.mmr };
}
