import type { NextRequest } from "next/server";
import { cached, failure } from "@/server/cache";
import { futuresHistory } from "@/server/quant/data";
import { analyzeVol } from "@/server/quant/vol";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** GARCH(1,1)/EWMA, rezim volatilitas, ATR expansion, variance ratio, volatility targeting. */
export async function GET(req: NextRequest) {
  const coin = (req.nextUrl.searchParams.get("coin") ?? "BTC").toUpperCase().replace(/USDT$/, "");
  if (!/^[A-Z0-9]{1,15}$/.test(coin)) return Response.json({ error: "Koin tidak valid" }, { status: 400 });
  try {
    const r = await cached(`qvol:${coin}`, 15 * 60_000, async () => {
      const s = await futuresHistory(coin, "1d");
      return { coin, at: Date.now(), bars: s.c.length, first: s.t[0], vol: analyzeVol(s), provenance: s.prov };
    });
    return Response.json(r.value);
  } catch (e) {
    return failure(e);
  }
}
