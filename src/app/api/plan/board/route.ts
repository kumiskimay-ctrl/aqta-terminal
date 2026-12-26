import { NextResponse, type NextRequest } from "next/server";
import { logAndSanitize } from "@/lib/apiError";
import { buildPlan } from "@/lib/plan/engine";
import { idxRound } from "@/lib/plan/idx";
import { avgValue, coinLong, cryptoContext, stockFast } from "@/server/planContext";
import { loadIdx } from "@/server/idxData";
import { loadBarang } from "@/server/barangData";
import { loadFundBulk } from "@/server/fundBulk";
import { MARKETS_KEY } from "@/server/markets";
import { peek } from "@/server/cache";
import type { MarketRow } from "@/lib/types";
import { toRow, type BoardRow } from "@/lib/plan/compact";
import { cached } from "@/server/cache";
import { sinceClose } from "@/lib/stocks/sessionTtl";
import { readyPanel } from "@/server/factorData";
import { okxCandles } from "@/server/okxSeries";

/** Papan sinyal: peringkat saham likuid IDX atau koin besar menurut skor (teknikal + konteks non-teknikal), dihitung sekali untuk semua pengguna. */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export interface Coverage { total: number; arus: number; valuasi: number; fund: number }
export interface BoardData { market: "stock" | "crypto"; at: number; rows: BoardRow[]; counts: Record<string, number>; note: string; coverage?: Coverage }

const COINS = ["BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "ADA", "AVAX", "LINK", "TON", "TRX", "DOT", "SUI", "NEAR", "LTC", "APT", "ARB", "OP", "INJ", "AAVE"];
const count = (rows: BoardRow[]) => rows.reduce<Record<string, number>>((a, r) => ((a[r.signal.id] = (a[r.signal.id] ?? 0) + 1), a), {});

export async function GET(req: NextRequest) {
  const m = req.nextUrl.searchParams.get("m") === "crypto" ? "crypto" : "stock";
  try {
    if (m === "stock") {
      const px = await readyPanel(Date.now() + 40_000);
      if (px.status === "error") return NextResponse.json({ error: px.error }, { status: 502 });
      if (px.status !== "ready") return NextResponse.json({ status: "building", progress: px.progress });
      // Data pendukung dimuat dulu (masing-masing sudah punya cache bersama). Bila ada yang kosong, hasil hanya disimpan
      // sebentar supaya papan tidak terkunci tanpa faktor arus atau valuasi sampai pasar tutup.
      const [idxRes, barangRes, fundRes] = await Promise.all([loadIdx().catch(() => null), loadBarang(px.px).catch(() => null), loadFundBulk().catch(() => null)]);
      const fundAll = fundRes?.value.rows ?? {};
      const idx = idxRes?.value ?? [];
      const barang = new Map((barangRes?.value.rows ?? []).map((x) => [x.code, x]));
      const complete = idx.length > 0 && barang.size > 0 && Object.keys(fundAll).length > 0;
      const r = await cached(complete ? "planboard3:stock" : "planboard3:stock:lite", complete ? sinceClose() : 3 * 60_000, async () => {
        const rows: BoardRow[] = [];
        const cov: Coverage = { total: 0, arus: 0, valuasi: 0, fund: 0 };
        for (const p of px.px) {
          if (p.c.length < 60) continue;
          const bars = p.c.map((c, i) => ({ t: p.t[i], o: c, h: c, l: c, c, v: p.vol[i] ?? 0 }));
          const liq = avgValue(bars);
          const ctx = stockFast(p.code, idx, barang.get(p.code) ?? null, liq, true, fundAll[p.code] ?? null);
          const plan = buildPlan(bars, { canShort: false, approx: true, round: idxRound, liquidity: liq, tilts: ctx.tilts, notes: [...ctx.notes, ...ctx.fundNotes], vetoes: ctx.vetoes });
          if (!plan) continue;
          rows.push(toRow(p.code, plan, p.sector, ctx.facts));
          cov.total++;
          if (ctx.tilts.some((t) => t.key === "arus")) cov.arus++;
          if (ctx.tilts.some((t) => t.key === "valuasi")) cov.valuasi++;
          if (ctx.tilts.some((t) => t.key === "growth" || t.key === "kualitas")) cov.fund++;
        }
        rows.sort((a, b) => b.score - a.score);
        return { rows, cov };
      });
      const { rows, cov } = r.value;
      const part = cov.arus < cov.total * 0.5 || cov.valuasi < cov.total * 0.5 || cov.fund < cov.total * 0.5;
      const note = `Papan menilai teknikal, arus pelaku (${cov.arus} dari ${cov.total} saham punya data), valuasi (${cov.valuasi} dari ${cov.total}), fundamental pendapatan, laba, dan ROE (${cov.fund} dari ${cov.total}), dan likuiditas.${part ? " Sebagian data pendukung belum tersedia, jadi urutan lebih bergantung pada teknikal; papan dihitung ulang beberapa menit lagi." : ""} Level adalah perkiraan dari harga penutupan; buka satu saham untuk rencana lengkap dengan laporan keuangan, struktur pemilik, dan data high-low.`;
      return NextResponse.json({ status: "ready", market: m, at: r.at, rows, counts: count(rows), note, coverage: cov } satisfies BoardData & { status: string });
    }
    const r = await cached("planboard3:crypto", 10 * 60_000, async () => {
      const rows: BoardRow[] = [];
      const mkRows = (await peek<MarketRow[]>(MARKETS_KEY).catch(() => null))?.value ?? null;
      for (let i = 0; i < COINS.length; i += 4) {
        const part = await Promise.allSettled(COINS.slice(i, i + 4).map((c) => okxCandles(c, "1D", 3)));
        const ctxs = await Promise.all(part.map((x, j) => (x.status === "fulfilled" ? cryptoContext(COINS[i + j], x.value.sort((a, b) => a.time - b.time), false).catch(() => null) : Promise.resolve(null))));
        part.forEach((x, j) => {
          if (x.status !== "fulfilled") return;
          const c = x.value.sort((a, b) => a.time - b.time), ctx = ctxs[j];
          const lg = coinLong(COINS[i + j], mkRows);
          const plan = buildPlan(c.map((k) => ({ t: k.time, o: k.open, h: k.high, l: k.low, c: k.close, v: k.volume })), { canShort: true, tilts: [...(ctx?.tilts ?? []), ...lg.tilts], notes: [...(ctx?.notes ?? []), ...lg.notes], vetoes: ctx?.vetoes, liquidity: avgValue(c.map((k) => ({ c: 1, v: k.volume }))) });
          if (plan) rows.push(toRow(COINS[i + j], plan, null, lg.facts ?? undefined));
        });
      }
      if (!rows.length) throw new Error("data OKX tidak terjangkau");
      rows.sort((a, b) => b.score - a.score);
      return rows;
    });
    return NextResponse.json({ status: "ready", market: m, at: r.at, rows: r.value, counts: count(r.value), note: "Candle harian perpetual OKX, ditambah funding, sentimen Fear & Greed, dan kekuatan terhadap BTC. Kripto bergerak 24 jam, jadi level bisa berubah cepat." } satisfies BoardData & { status: string });
  } catch (e) {
    return NextResponse.json({ error: logAndSanitize("plan-board", e, "Papan sinyal belum bisa dibuat. Coba lagi sebentar lagi.") }, { status: 502 });
  }
}
