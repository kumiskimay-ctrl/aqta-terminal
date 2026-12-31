import { NextResponse, type NextRequest } from "next/server";
import { logAndSanitize } from "@/lib/apiError";
import { buildPlan, STYLES, type Plan } from "@/lib/plan/engine";
import { coinConsensus } from "@/server/consensus";
import { idxRound } from "@/lib/plan/idx";
import { readyPanel } from "@/server/factorData";
import { loadBarang } from "@/server/barangData";
import { loadFundBulk } from "@/server/fundBulk";
import { MARKETS_KEY } from "@/server/markets";
import type { MarketRow } from "@/lib/types";
import { avgValue, coinLong, cryptoContext, mergeTilts, stockDeep, stockFast } from "@/server/planContext";
import { loadIdx } from "@/server/idxData";
import { cached, peek } from "@/server/cache";
import { loadOhlc } from "@/server/stockOhlc";
import { okxCandles } from "@/server/okxSeries";
import type { BarangFull } from "@/lib/stocks/barang";

/**
 * Outlook, sinyal, dan trade plan satu aset (saham IDX atau koin kripto) untuk tiga gaya sekaligus.
 * Hasil dibagi ke semua pengguna (cache), jadi tidak ada beban tambahan per pengguna.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export interface PlanData { market: "stock" | "crypto"; symbol: string; name: string | null; sector: string | null; at: number; stale: boolean; plan: Plan }


/** Data fundamental berasal dari sumber gratis yang kadang lambat: bila lewat batas, rencana tetap dibuat tanpa bagian itu. */
function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([p, new Promise<T>((res) => setTimeout(() => res(fallback), ms))]);
}

export async function GET(req: NextRequest) {
  const m = req.nextUrl.searchParams.get("m") === "crypto" ? "crypto" : "stock";
  const s = (req.nextUrl.searchParams.get("s") ?? "").toUpperCase();
  if (m === "stock" ? !/^[A-Z]{4}$/.test(s) : !/^[A-Z0-9]{2,10}$/.test(s)) return NextResponse.json({ error: "Kode tidak valid." }, { status: 400 });
  try {
    const r = await cached(`plan3:${m}:${s}`, 15 * 60_000, async () => {
      if (m === "stock") {
        const ohlc = (await loadOhlc(s, "1D")).value;
        const bars = ohlc.map((x) => ({ t: x.time, o: x.open, h: x.high, l: x.low, c: x.close, v: x.volume }));
        const liq = avgValue(bars);
        const idx = (await loadIdx().catch(() => null))?.value ?? [];
        const rp = await readyPanel(Date.now() + 4_000).catch(() => null);
        const all = rp?.status === "ready" ? (await loadBarang(rp.px).catch(() => null))?.value.rows : (await peek<{ rows: BarangFull[] }>("barang"))?.value?.rows;
        const barang = all?.find((r) => r.code === s) ?? null;
        const fund = (await loadFundBulk().catch(() => null))?.value.rows[s] ?? null;
        const fast = stockFast(s, idx, barang, liq, true, fund);
        const deep = await withTimeout(stockDeep(s), 30_000, { tilts: [], notes: [], vetoes: [] });
        const plan = buildPlan(bars, {
          canShort: false, round: idxRound, liquidity: liq,
          tilts: mergeTilts(fast.tilts, deep.tilts), notes: [...deep.notes, ...(deep.notes.some((n) => n.group === "Fundamental") ? [] : fast.fundNotes), ...fast.notes], vetoes: [...fast.vetoes, ...deep.vetoes],
        });
        if (!plan) throw new Error("riwayat harga belum cukup (kurang dari 30 hari)");
        return { name: fast.name, sector: fast.sector, plan };
      }
      const c = (await okxCandles(s, "1D", 3)).sort((a, b) => a.time - b.time);
      const ctx = await cryptoContext(s, c, true);
      const lg = coinLong(s, (await peek<MarketRow[]>(MARKETS_KEY).catch(() => null))?.value ?? null);
      // Sinyal beli hanya boleh keluar bila verdict terpadu (teknikal + quant + keadaan sekitar) juga LONG; kalau tidak, ditahan jadi "tunggu".
      const uni = await withTimeout(coinConsensus(s).then((p) => p.consensus), 15_000, null).catch(() => null);
      const uniVeto = uni && uni.final !== "LONG" ? [{ text: `verdict terpadu ${uni.final}${uni.final === "WAIT" && uni.lean !== "WAIT" ? ` (condong ${uni.lean === "LONG" ? "naik" : "turun"})` : ""}, belum searah untuk membeli`, styles: STYLES }] : [];
      const plan = buildPlan(c.map((x) => ({ t: x.time, o: x.open, h: x.high, l: x.low, c: x.close, v: x.volume })), { canShort: true, tilts: [...ctx.tilts, ...lg.tilts], notes: [...ctx.notes, ...lg.notes], vetoes: [...ctx.vetoes, ...uniVeto], liquidity: avgValue(c.map((x) => ({ c: 1, v: x.volume }))) });
      if (!plan) throw new Error("riwayat harga belum cukup");
      return { name: null, sector: null, plan };
    });
    return NextResponse.json({ market: m, symbol: s, name: r.value.name, sector: r.value.sector, at: r.at, stale: r.stale, plan: r.value.plan } satisfies PlanData);
  } catch (e) {
    return NextResponse.json({ error: logAndSanitize("plan", e, `Rencana ${s} belum bisa dibuat. Coba lagi sebentar lagi.`) }, { status: 502 });
  }
}
