import { failure } from "@/server/cache";
import { loadIdx } from "@/server/idxData";

/**
 * Semua saham IDX dengan harga, perubahan, volume, nilai transaksi, valuasi, dan sektor.
 * Sumber: endpoint screener publik TradingView (gratis, tanpa kunci). Data bursa tertunda ±10 menit. Cache 2 menit.
 */
export const dynamic = "force-dynamic";

export interface IdxRow {
  code: string;
  name: string;
  price: number | null;
  ch: number | null;
  volume: number | null;
  value: number | null;
  mcap: number | null;
  sector: string | null;
  pe: number | null;
  pb: number | null;
  dy: number | null;
  w1: number | null;
  m1: number | null;
  m3: number | null;
  ytd: number | null;
  y1: number | null;
  rsi: number | null;
  rating: number | null;
  rvol: number | null;
  logo: string | null;
}
export interface IdxData {
  at: number;
  stale: boolean;
  rows: IdxRow[];
}

export async function GET() {
  try {
    const { value, at, stale } = await loadIdx();
    return Response.json({ rows: value, at, stale } satisfies IdxData);
  } catch (error) {
    return failure(error);
  }
}
