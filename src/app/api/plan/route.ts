import { NextResponse, type NextRequest } from "next/server";
import { buildPlan, type Plan, type Tilt } from "@/lib/plan/engine";
import { cached, peek } from "@/server/cache";
import { sinceClose } from "@/lib/stocks/sessionTtl";
import { loadOhlc } from "@/server/stockOhlc";
import { okxCandles } from "@/server/okxSeries";
import type { BarangFull } from "@/lib/stocks/barang";
import type { IdxRow } from "@/app/api/idx/route";

/**
 * Outlook, sinyal, dan trade plan satu aset (saham IDX atau koin kripto) untuk tiga gaya sekaligus.
 * Hasil dibagi ke semua pengguna (cache), jadi tidak ada beban tambahan per pengguna.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export interface PlanData { market: "stock" | "crypto"; symbol: string; name: string | null; sector: string | null; at: number; stale: boolean; plan: Plan }

const clamp = (x: number, a = -1, b = 1) => Math.min(b, Math.max(a, x));
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };

/** Konteks tambahan saham dari data yang sudah ada di cache (arus volume, asing, pemegang besar, kekuatan relatif sektor). */
async function stockTilts(code: string): Promise<{ tilts: Tilt[]; name: string | null; sector: string | null }> {
  const tilts: Tilt[] = [];
  const idx = (await peek<IdxRow[]>("idx"))?.value ?? [];
  const row = idx.find((r) => r.code === code) ?? null;
  const barang = (await peek<{ rows: BarangFull[] }>("barang"))?.value?.rows.find((r) => r.code === code) ?? null;
  if (barang) {
    tilts.push({ key: "arus", label: "Arus beli dan jual", score: clamp(barang.pct20 / 0.35), weight: 1.5, note: barang.pct20 >= 0 ? `Akumulasi: volume saat harga naik lebih besar ${Math.round(barang.pct20 * 100)}% dari total 20 hari.` : `Distribusi: volume saat harga turun lebih besar ${Math.round(Math.abs(barang.pct20) * 100)}% dari total 20 hari.` });
    if (barang.foreignLot20 != null && barang.foreignLot20 !== 0) tilts.push({ key: "asing", label: "Investor asing", score: barang.foreignLot20 > 0 ? 0.6 : -0.6, weight: 1, note: barang.foreignLot20 > 0 ? "Investor asing membeli bersih dalam 20 hari." : "Investor asing menjual bersih dalam 20 hari." });
    const up = barang.movers.filter((m) => m.kind === "BARU" || m.kind === "NAIK").length, dn = barang.movers.filter((m) => m.kind === "TURUN" || m.kind === "KELUAR").length;
    if (up + dn > 0) tilts.push({ key: "pemegang", label: "Pemegang besar", score: clamp((up - dn) / 3), weight: 0.7, note: up >= dn ? `${up} pemegang besar menambah atau masuk baru di laporan KSEI terakhir.` : `${dn} pemegang besar mengurangi atau keluar di laporan KSEI terakhir.` });
  }
  if (row && row.m1 != null && row.sector) {
    const med = median(idx.filter((r) => r.sector === row.sector && r.m1 != null).map((r) => r.m1 as number));
    if (med != null) { const d = row.m1 - med; tilts.push({ key: "relatif", label: "Dibanding sektor", score: clamp(d / 10), weight: 0.8, note: `Dalam 1 bulan ${d >= 0 ? "unggul" : "tertinggal"} ${Math.abs(d).toFixed(1)} poin dari median sektor ${row.sector}.` }); }
  }
  return { tilts, name: row?.name ?? null, sector: row?.sector ?? null };
}

export async function GET(req: NextRequest) {
  const m = req.nextUrl.searchParams.get("m") === "crypto" ? "crypto" : "stock";
  const s = (req.nextUrl.searchParams.get("s") ?? "").toUpperCase();
  if (m === "stock" ? !/^[A-Z]{4}$/.test(s) : !/^[A-Z0-9]{2,10}$/.test(s)) return NextResponse.json({ error: "Kode tidak valid." }, { status: 400 });
  try {
    const r = await cached(`plan:${m}:${s}`, m === "stock" ? sinceClose() : 10 * 60_000, async () => {
      if (m === "stock") {
        const ohlc = (await loadOhlc(s, "1D")).value;
        const ctx = await stockTilts(s);
        const plan = buildPlan(ohlc.map((x) => ({ t: x.time, o: x.open, h: x.high, l: x.low, c: x.close, v: x.volume })), { canShort: false, tilts: ctx.tilts });
        if (!plan) throw new Error("riwayat harga belum cukup (kurang dari 30 hari)");
        return { name: ctx.name, sector: ctx.sector, plan };
      }
      const c = (await okxCandles(s, "1D", 3)).sort((a, b) => a.time - b.time);
      const plan = buildPlan(c.map((x) => ({ t: x.time, o: x.open, h: x.high, l: x.low, c: x.close, v: x.volume })), { canShort: true });
      if (!plan) throw new Error("riwayat harga belum cukup");
      return { name: null, sector: null, plan };
    });
    return NextResponse.json({ market: m, symbol: s, name: r.value.name, sector: r.value.sector, at: r.at, stale: r.stale, plan: r.value.plan } satisfies PlanData);
  } catch (e) {
    return NextResponse.json({ error: `Rencana ${s} belum bisa dibuat: ${e instanceof Error ? e.message : "gagal"}.` }, { status: 502 });
  }
}
