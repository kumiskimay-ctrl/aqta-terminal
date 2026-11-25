import type { NextRequest } from "next/server";
import { cached, failure, getJson } from "@/server/cache";

/**
 * Opsi BTC/ETH dari Deribit (API publik gratis): OI per strike & expiry, put/call ratio, max pain, DVOL.
 * Cache 2 menit.
 */
export const dynamic = "force-dynamic";

interface Summary {
  instrument_name: string;
  open_interest: number;
  volume: number;
  mark_price: number;
  underlying_price: number;
  mark_iv?: number;
}

export interface OptionsData {
  at: number;
  stale: boolean;
  ccy: string;
  spot: number;
  callOi: number;
  putOi: number;
  callVol: number;
  putVol: number;
  /** Nilai notional OI dalam USD */
  notional: number;
  expiries: { expiry: string; ts: number; callOi: number; putOi: number; maxPain: number | null }[];
  strikes: { strike: number; callOi: number; putOi: number }[];
  dvol: { t: number; v: number }[];
}

const MONTHS: Record<string, number> = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11 };
function expiryTs(code: string) {
  const m = /^(\d{1,2})([A-Z]{3})(\d{2})$/.exec(code);
  return m ? Date.UTC(2000 + Number(m[3]), MONTHS[m[2]], Number(m[1]), 8) : 0;
}

/** Max pain: strike dengan total nilai intrinsik (yang dibayar penjual opsi) paling kecil. */
function maxPain(rows: { strike: number; type: "C" | "P"; oi: number }[]) {
  const strikes = [...new Set(rows.map((r) => r.strike))].sort((a, b) => a - b);
  let best: number | null = null;
  let min = Infinity;
  for (const s of strikes) {
    let pain = 0;
    for (const r of rows) pain += r.oi * (r.type === "C" ? Math.max(0, s - r.strike) : Math.max(0, r.strike - s));
    if (pain < min) {
      min = pain;
      best = s;
    }
  }
  return best;
}

export async function GET(req: NextRequest) {
  const ccy = req.nextUrl.searchParams.get("ccy") === "ETH" ? "ETH" : "BTC";
  try {
    const { value, at, stale } = await cached(`options:${ccy}`, 120_000, async () => {
      const now = Date.now();
      const [book, dvol] = await Promise.all([
        getJson<{ result: Summary[] }>(`https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency=${ccy}&kind=option`),
        getJson<{ result: { data: [number, number, number, number, number][] } }>(
          `https://www.deribit.com/api/v2/public/get_volatility_index_data?currency=${ccy}&start_timestamp=${now - 90 * 86400_000}&end_timestamp=${now}&resolution=1D`,
        ).catch(() => ({ result: { data: [] } })),
      ]);
      const rows = book.result
        .map((s) => {
          const [, exp, strike, type] = s.instrument_name.split("-");
          return { exp, strike: Number(strike), type: type as "C" | "P", oi: s.open_interest, vol: s.volume, spot: s.underlying_price };
        })
        .filter((r) => r.strike > 0);
      const spot = rows.find((r) => r.spot)?.spot ?? 0;
      const sum = (f: (r: (typeof rows)[number]) => boolean, k: "oi" | "vol") => rows.filter(f).reduce((a, r) => a + r[k], 0);
      const expiries = [...new Set(rows.map((r) => r.exp))]
        .map((e) => {
          const mine = rows.filter((r) => r.exp === e);
          return {
            expiry: e,
            ts: expiryTs(e),
            callOi: mine.filter((r) => r.type === "C").reduce((a, r) => a + r.oi, 0),
            putOi: mine.filter((r) => r.type === "P").reduce((a, r) => a + r.oi, 0),
            maxPain: maxPain(mine),
          };
        })
        .sort((a, b) => a.ts - b.ts);
      const byStrike = new Map<number, { strike: number; callOi: number; putOi: number }>();
      for (const r of rows) {
        const s = byStrike.get(r.strike) ?? { strike: r.strike, callOi: 0, putOi: 0 };
        if (r.type === "C") s.callOi += r.oi;
        else s.putOi += r.oi;
        byStrike.set(r.strike, s);
      }
      const strikes = [...byStrike.values()]
        .filter((s) => s.strike > spot * 0.4 && s.strike < spot * 2)
        .sort((a, b) => a.strike - b.strike);
      const callOi = sum((r) => r.type === "C", "oi");
      const putOi = sum((r) => r.type === "P", "oi");
      return {
        ccy,
        spot,
        callOi,
        putOi,
        callVol: sum((r) => r.type === "C", "vol"),
        putVol: sum((r) => r.type === "P", "vol"),
        notional: (callOi + putOi) * spot,
        expiries,
        strikes,
        dvol: dvol.result.data.map(([t, , , , close]) => ({ t, v: close })),
      };
    });
    return Response.json({ ...value, at, stale } satisfies OptionsData);
  } catch (error) {
    return failure(error);
  }
}
