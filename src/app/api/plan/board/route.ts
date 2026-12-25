import { NextResponse, type NextRequest } from "next/server";
import { buildPlan } from "@/lib/plan/engine";
import { toRow, type BoardRow } from "@/lib/plan/compact";
import { cached } from "@/server/cache";
import { sinceClose } from "@/lib/stocks/sessionTtl";
import { readyPanel } from "@/server/factorData";
import { okxCandles } from "@/server/okxSeries";

/** Papan sinyal: peringkat saham likuid IDX atau koin besar menurut skor, dihitung sekali untuk semua pengguna. */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export interface BoardData { market: "stock" | "crypto"; at: number; rows: BoardRow[]; counts: Record<string, number>; note: string }

const COINS = ["BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "ADA", "AVAX", "LINK", "TON", "TRX", "DOT", "SUI", "NEAR", "LTC", "APT", "ARB", "OP", "INJ", "AAVE"];
const count = (rows: BoardRow[]) => rows.reduce<Record<string, number>>((a, r) => ((a[r.signal.id] = (a[r.signal.id] ?? 0) + 1), a), {});

export async function GET(req: NextRequest) {
  const m = req.nextUrl.searchParams.get("m") === "crypto" ? "crypto" : "stock";
  try {
    if (m === "stock") {
      const px = await readyPanel(Date.now() + 40_000);
      if (px.status === "error") return NextResponse.json({ error: px.error }, { status: 502 });
      if (px.status !== "ready") return NextResponse.json({ status: "building", progress: px.progress });
      const r = await cached("planboard:stock", sinceClose(), async () => {
        const rows: BoardRow[] = [];
        for (const p of px.px) {
          if (p.c.length < 60) continue;
          const bars = p.c.map((c, i) => ({ t: p.t[i], o: c, h: c, l: c, c, v: p.vol[i] ?? 0 }));
          const plan = buildPlan(bars, { canShort: false, approx: true });
          if (plan) rows.push(toRow(p.code, plan, p.sector));
        }
        rows.sort((a, b) => b.score - a.score);
        return rows;
      });
      return NextResponse.json({ status: "ready", market: m, at: r.at, rows: r.value, counts: count(r.value), note: "Level pada papan adalah perkiraan dari harga penutupan. Buka satu saham untuk rencana lengkap dengan data high, low, dan arus pelaku." } satisfies BoardData & { status: string });
    }
    const r = await cached("planboard:crypto", 10 * 60_000, async () => {
      const rows: BoardRow[] = [];
      for (let i = 0; i < COINS.length; i += 4) {
        const part = await Promise.allSettled(COINS.slice(i, i + 4).map((c) => okxCandles(c, "1D", 2)));
        part.forEach((x, j) => {
          if (x.status !== "fulfilled") return;
          const c = x.value.sort((a, b) => a.time - b.time);
          const plan = buildPlan(c.map((k) => ({ t: k.time, o: k.open, h: k.high, l: k.low, c: k.close, v: k.volume })), { canShort: true });
          if (plan) rows.push(toRow(COINS[i + j], plan));
        });
      }
      if (!rows.length) throw new Error("data OKX tidak terjangkau");
      rows.sort((a, b) => b.score - a.score);
      return rows;
    });
    return NextResponse.json({ status: "ready", market: m, at: r.at, rows: r.value, counts: count(r.value), note: "Candle harian perpetual OKX. Kripto bergerak 24 jam, jadi level bisa berubah cepat." } satisfies BoardData & { status: string });
  } catch (e) {
    return NextResponse.json({ error: `Papan sinyal belum bisa dibuat: ${e instanceof Error ? e.message : "gagal"}.` }, { status: 502 });
  }
}
