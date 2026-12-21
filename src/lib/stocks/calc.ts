/** Kalkulator investasi saham IDX. Fungsi murni: semua angka berasal dari input pengguna, tanpa data karangan. 1 lot = 100 lembar. */
export const LOT = 100;
const ok = (...xs: number[]) => xs.every((x) => Number.isFinite(x));

export interface AvgIn { lots0: number; price0: number; lots1: number; price1: number; fee?: number; last?: number }
export interface AvgOut { lots: number; shares: number; avg: number; cost: number; plPct: number | null; plRp: number | null }
/** Harga rata-rata baru setelah membeli tambahan. fee = biaya beli persen, ditambahkan ke pembelian baru. */
export function averageDown(i: AvgIn): AvgOut | null {
  if (!ok(i.lots0, i.price0, i.lots1, i.price1) || i.lots0 < 0 || i.lots1 < 0 || i.price0 <= 0 || i.price1 <= 0 || i.lots0 + i.lots1 <= 0) return null;
  const f = 1 + (i.fee ?? 0) / 100;
  const cost = i.lots0 * LOT * i.price0 + i.lots1 * LOT * i.price1 * f;
  const shares = (i.lots0 + i.lots1) * LOT;
  const avg = cost / shares;
  const last = i.last != null && Number.isFinite(i.last) && i.last > 0 ? i.last : null;
  return { lots: i.lots0 + i.lots1, shares, avg, cost, plPct: last ? (last / avg - 1) * 100 : null, plRp: last ? last * shares - cost : null };
}
/** Berapa lot yang harus dibeli pada harga `price1` agar rata-rata turun ke `target`. null bila mustahil. */
export function lotsForTarget(lots0: number, price0: number, price1: number, target: number): number | null {
  if (!ok(lots0, price0, price1, target) || lots0 <= 0 || price0 <= 0 || price1 <= 0 || target <= 0) return null;
  if (!(price1 < target && target < price0)) return null;
  return Math.ceil((lots0 * (price0 - target)) / (target - price1));
}

export interface RightsIn { price: number; old: number; neu: number; exercise: number; shares: number; avg?: number }
export interface RightsOut { terp: number; rightValue: number; rights: number; newShares: number; payment: number; dilutionPct: number; newAvg: number | null; plAtTerp: number | null }
/** Rights issue: rasio `old` lama : `neu` baru. TERP = harga teoritis setelah rights (ex-rights). */
export function rightsIssue(i: RightsIn): RightsOut | null {
  if (!ok(i.price, i.old, i.neu, i.exercise, i.shares) || i.price <= 0 || i.old <= 0 || i.neu <= 0 || i.exercise < 0 || i.shares <= 0) return null;
  const terp = (i.old * i.price + i.neu * i.exercise) / (i.old + i.neu);
  const newShares = Math.floor((i.shares * i.neu) / i.old);
  const payment = newShares * i.exercise;
  const hasAvg = i.avg != null && Number.isFinite(i.avg) && i.avg > 0;
  const newAvg = hasAvg ? (i.shares * (i.avg as number) + payment) / (i.shares + newShares) : null;
  return { terp, rightValue: Math.max(0, i.price - terp), rights: newShares, newShares, payment, dilutionPct: (terp / i.price - 1) * 100, newAvg, plAtTerp: newAvg != null ? (terp / newAvg - 1) * 100 : null };
}

/** Kenaikan yang dibutuhkan untuk balik modal setelah rugi `lossPct` persen. */
export function recoveryFromLoss(lossPct: number): number | null {
  if (!ok(lossPct) || lossPct <= 0 || lossPct >= 100) return null;
  return (lossPct / (100 - lossPct)) * 100;
}
export function recoveryFromPrices(buy: number, now: number): { lossPct: number; gainPct: number } | null {
  if (!ok(buy, now) || buy <= 0 || now <= 0) return null;
  return { lossPct: (1 - now / buy) * 100, gainPct: (buy / now - 1) * 100 };
}

export interface DivIn { lots: number; price: number; dps: number; years: number; divGrowth: number; priceGrowth: number; tax: number; reinvest: boolean }
export interface DivRow { year: number; shares: number; price: number; gross: number; net: number; value: number; yieldOnPrice: number; lotsFromDiv: number }
export interface DivOut { rows: DivRow[]; firstLotYear: number | null; totalNet: number }
/** Simulasi dividen tahunan: dividen bersih (setelah pajak) opsional dibelikan saham lagi pada harga tahun itu (efek bola salju). */
export function dividendSim(i: DivIn): DivOut | null {
  if (!ok(i.lots, i.price, i.dps, i.years, i.divGrowth, i.priceGrowth, i.tax) || i.lots <= 0 || i.price <= 0 || i.dps < 0 || i.years < 1 || i.years > 40 || i.tax < 0 || i.tax >= 100) return null;
  let shares = i.lots * LOT, price = i.price, dps = i.dps, carry = 0, firstLotYear: number | null = null, totalNet = 0;
  const rows: DivRow[] = [];
  for (let y = 1; y <= i.years; y++) {
    const gross = shares * dps, net = gross * (1 - i.tax / 100);
    totalNet += net;
    let lotsFromDiv = 0;
    if (i.reinvest) {
      carry += net;
      lotsFromDiv = Math.floor(carry / (price * LOT));
      carry -= lotsFromDiv * price * LOT;
      shares += lotsFromDiv * LOT;
    } else if (net >= price * LOT) lotsFromDiv = Math.floor(net / (price * LOT));
    if (firstLotYear == null && lotsFromDiv >= 1) firstLotYear = y;
    rows.push({ year: y, shares, price, gross, net, value: shares * price, yieldOnPrice: price > 0 ? (dps / price) * 100 : 0, lotsFromDiv });
    price *= 1 + i.priceGrowth / 100;
    dps *= 1 + i.divGrowth / 100;
  }
  return { rows, firstLotYear, totalNet };
}

export interface AllocIn { capital: number; items: { name: string; weight: number; price?: number }[] }
export interface AllocRow { name: string; weight: number; pct: number; amount: number; lots: number | null; used: number | null; left: number }
/** Pembagian modal proporsional. Bobot dinormalkan; bila harga diisi, dihitung lot bulat dan sisa dana. */
export function allocate(i: AllocIn): { rows: AllocRow[]; sumWeight: number; leftover: number } | null {
  if (!ok(i.capital) || i.capital <= 0 || !i.items.length || i.items.some((x) => !ok(x.weight) || x.weight < 0)) return null;
  const sum = i.items.reduce((a, x) => a + x.weight, 0);
  if (sum <= 0) return null;
  const rows = i.items.map((x) => {
    const pct = (x.weight / sum) * 100, amount = (i.capital * x.weight) / sum;
    const p = x.price != null && Number.isFinite(x.price) && x.price > 0 ? x.price : null;
    const lots = p ? Math.floor(amount / (p * LOT)) : null, used = p && lots != null ? lots * p * LOT : null;
    return { name: x.name, weight: x.weight, pct, amount, lots, used, left: used != null ? amount - used : 0 };
  });
  return { rows, sumWeight: sum, leftover: rows.reduce((a, r) => a + r.left, 0) };
}
