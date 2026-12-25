import { NextResponse, type NextRequest } from "next/server";
import { buildPlan } from "@/lib/plan/engine";
import { idxRound } from "@/lib/plan/idx";
import { avgValue, cryptoContext, stockFast } from "@/server/planContext";
import { loadIdx } from "@/server/idxData";
import { peek } from "@/server/cache";
import type { BarangFull } from "@/lib/stocks/barang";
import { toRow, type BoardRow } from "@/lib/plan/compact";
import { cached } from "@/server/cache";
import { sinceClose } from "@/lib/stocks/sessionTtl";
import { readyPanel } from "@/server/factorData";
import { okxCandles } from "@/server/okxSeries";

/** Papan sinyal: peringkat saham likuid IDX atau koin besar menurut skor (teknikal + konteks non-teknikal), dihitung sekali untuk semua pengguna. */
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
      const r = await cached("planboard2:stock", sinceClose(), async () => {
        const rows: BoardRow[] = [];
        const idx = (await loadIdx().catch(() => null))?.value ?? [];
        const barang = new Map(((await peek<{ rows: BarangFull[] }>("barang"))?.value?.rows ?? []).map((r) => [r.code, r]));
        for (const p of px.px) {
          if (p.c.length < 60) continue;
          const bars = p.c.map((c, i) => ({ t: p.t[i], o: c, h: c, l: c, c, v: p.vol[i] ?? 0 }));
          const liq = avgValue(bars);
          const ctx = stockFast(p.code, idx, barang.get(p.code) ?? null, liq, true);
          const plan = buildPlan(bars, { canShort: false, approx: true, round: idxRound, liquidity: liq, tilts: ctx.tilts, notes: ctx.notes, vetoes: ctx.vetoes });
          if (plan) rows.push(toRow(p.code, plan, p.sector));
        }
        rows.sort((a, b) => b.score - a.score);
        return rows;
      });
      return NextResponse.json({ status: "ready", market: m, at: r.at, rows: r.value, counts: count(r.value), note: "Papan menilai teknikal, arus pelaku, valuasi, dan likuiditas. Level adalah perkiraan dari harga penutupan; buka satu saham untuk rencana lengkap dengan laporan keuangan, struktur pemilik, dan data high-low." } satisfies BoardData & { status: string });
    }
    const r = await cached("planboard2:crypto", 10 * 60_000, async () => {
      const rows: BoardRow[] = [];
      for (let i = 0; i < COINS.length; i += 4) {
        const part = await Promise.allSettled(COINS.slice(i, i + 4).map((c) => okxCandles(c, "1D", 2)));
        const ctxs = await Promise.all(part.map((x, j) => (x.status === "fulfilled" ? cryptoContext(COINS[i + j], x.value.sort((a, b) => a.time - b.time), false).catch(() => null) : Promise.resolve(null))));
        part.forEach((x, j) => {
          if (x.status !== "fulfilled") return;
          const c = x.value.sort((a, b) => a.time - b.time), ctx = ctxs[j];
          const plan = buildPlan(c.map((k) => ({ t: k.time, o: k.open, h: k.high, l: k.low, c: k.close, v: k.volume })), { canShort: true, tilts: ctx?.tilts, notes: ctx?.notes, vetoes: ctx?.vetoes });
          if (plan) rows.push(toRow(COINS[i + j], plan));
        });
      }
      if (!rows.length) throw new Error("data OKX tidak terjangkau");
      rows.sort((a, b) => b.score - a.score);
      return rows;
    });
    return NextResponse.json({ status: "ready", market: m, at: r.at, rows: r.value, counts: count(r.value), note: "Candle harian perpetual OKX, ditambah funding, sentimen Fear & Greed, dan kekuatan terhadap BTC. Kripto bergerak 24 jam, jadi level bisa berubah cepat." } satisfies BoardData & { status: string });
  } catch (e) {
    return NextResponse.json({ error: `Papan sinyal belum bisa dibuat: ${e instanceof Error ? e.message : "gagal"}.` }, { status: 502 });
  }
}
