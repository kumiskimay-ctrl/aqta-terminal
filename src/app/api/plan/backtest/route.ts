import { NextResponse, type NextRequest } from "next/server";
import { logAndSanitize } from "@/lib/apiError";
import { cached } from "@/server/cache";
import { loadOhlc } from "@/server/stockOhlc";
import { okxCandles } from "@/server/okxSeries";
import { idxRound } from "@/lib/plan/idx";
import { summarize, walkForward, type BacktestSummary } from "@/lib/plan/backtest";
import type { Bar } from "@/lib/plan/engine";

/** Uji historis komponen grafik mesin Sinyal & Trade Plan pada aset besar. Dihitung sekali sehari dan dibagi ke semua pengguna. */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const COINS = ["BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "ADA", "LINK"];
const STOCKS = ["BBCA", "BBRI", "BMRI", "TLKM", "ASII", "UNVR", "ICBP", "ADRO", "BBNI", "KLBF"];

export interface BacktestData extends BacktestSummary { market: "stock" | "crypto"; at: number; universe: string[]; bars: number }

export async function GET(req: NextRequest) {
  const m = req.nextUrl.searchParams.get("m") === "crypto" ? "crypto" : "stock";
  try {
    const r = await cached(`plan-bt2:${m}`, 24 * 3600_000, async () => {
      const list = m === "crypto" ? COINS : STOCKS;
      const loaded = await Promise.all(list.map(async (s) => {
        try {
          if (m === "crypto") {
            const c = (await okxCandles(s, "1D", 9)).sort((a, b) => a.time - b.time);
            return { s, bars: c.map((x) => ({ t: x.time, o: x.open, h: x.high, l: x.low, c: x.close, v: x.volume })) as Bar[] };
          }
          const o = (await loadOhlc(s, "1D")).value;
          return { s, bars: o.map((x) => ({ t: x.time, o: x.open, h: x.high, l: x.low, c: x.close, v: x.volume })) as Bar[] };
        } catch { return { s, bars: [] as Bar[] }; }
      }));
      const ok = loaded.filter((x) => x.bars.length >= 320);
      if (ok.length < 3) throw new Error("riwayat harga belum cukup untuk diuji");
      const runs = ok.map((x) => walkForward(x.bars, { round: m === "stock" ? idxRound : undefined }));
      return { ...summarize(runs), market: m as "stock" | "crypto", universe: ok.map((x) => x.s), bars: Math.round(ok.reduce((s, x) => s + x.bars.length, 0) / ok.length) };
    });
    return NextResponse.json({ ...r.value, at: r.at } satisfies BacktestData);
  } catch (e) {
    return NextResponse.json({ error: logAndSanitize("plan-backtest", e, "Uji historis belum bisa dihitung. Coba lagi sebentar lagi.") }, { status: 502 });
  }
}
