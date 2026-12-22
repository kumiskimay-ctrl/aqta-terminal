/** Basis futures berjangka (dated): parser nama kontrak dan perhitungan basis tahunan. Murni, bisa diuji. */

export interface DatedRow {
  coin: string;
  contract: string;
  expiry: number;
  daysToExpiry: number;
  mark: number;
  index: number;
  basisPct: number;
  /** basis dianualkan: (mark/index − 1) × 365 / hari; ekstrapolasi, bukan jaminan */
  annualizedPct: number;
  source: "Binance COIN-M" | "Deribit";
  oiUsd: number | null;
}

const MONTHS: Record<string, number> = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11 };
const DAY = 86_400_000;

/** Binance COIN-M: "BTCUSD_260327" -> kedaluwarsa 2026-03-27 08:00 UTC. */
export function parseBinanceDelivery(symbol: string): { coin: string; expiry: number } | null {
  const m = /^([A-Z0-9]+?)USD_(\d{2})(\d{2})(\d{2})$/.exec(symbol);
  if (!m) return null;
  const t = Date.UTC(2000 + Number(m[2]), Number(m[3]) - 1, Number(m[4]), 8);
  return Number.isFinite(t) ? { coin: m[1], expiry: t } : null;
}

/** Deribit: "BTC-27MAR26" -> kedaluwarsa 2026-03-27 08:00 UTC. Perpetual ("BTC-PERPETUAL") menghasilkan null. */
export function parseDeribit(name: string): { coin: string; expiry: number } | null {
  const m = /^([A-Z0-9]+)-(\d{1,2})([A-Z]{3})(\d{2})$/.exec(name);
  if (!m || !(m[3] in MONTHS)) return null;
  const t = Date.UTC(2000 + Number(m[4]), MONTHS[m[3]], Number(m[2]), 8);
  return Number.isFinite(t) ? { coin: m[1], expiry: t } : null;
}

export function datedRow(o: { coin: string; contract: string; expiry: number; mark: number; index: number; source: DatedRow["source"]; oiUsd?: number | null }, now = Date.now()): DatedRow | null {
  const days = (o.expiry - now) / DAY;
  if (!(days > 0.5) || !(o.mark > 0) || !(o.index > 0)) return null;
  const basis = (o.mark / o.index - 1) * 100;
  return { coin: o.coin, contract: o.contract, expiry: o.expiry, daysToExpiry: days, mark: o.mark, index: o.index, basisPct: basis, annualizedPct: (basis * 365) / days, source: o.source, oiUsd: o.oiUsd ?? null };
}
