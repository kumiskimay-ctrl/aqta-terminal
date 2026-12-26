import { put } from "@/server/cache";
import { cronAuthorized } from "@/server/cronAuth";
import { loadMarkets, MARKETS_KEY } from "@/server/markets";
import { CATEGORIES_KEY, GLOBAL_KEY, TRENDING_KEY, loadCategories, loadGlobal, loadTrending } from "@/server/snapshots";

/** Penjadwal (GitHub Actions tiap 5 menit) menyegarkan daftar pasar ke Redis. Gagal: salinan lama dibiarkan. */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  if (!cronAuthorized(req)) return Response.json({ error: "tidak berwenang" }, { status: 401 });
  try {
    const rows = await loadMarkets();
    if (rows.length < 50) throw new Error(`hanya ${rows.length} koin, tidak disimpan`);
    const at = await put(MARKETS_KEY, rows);
    // Data CoinGecko lain yang sama untuk semua pengguna: disegarkan di sini satu per satu (tiap 5 menit), bukan oleh pengguna.
    const extra: Record<string, string> = {};
    for (const [key, load] of [[GLOBAL_KEY, loadGlobal], [TRENDING_KEY, loadTrending], [CATEGORIES_KEY, loadCategories]] as const) {
      try { await put(key, await load()); extra[key] = "ok"; } catch (e) { extra[key] = e instanceof Error ? e.message : "gagal"; }
    }
    return Response.json({ ok: true, coins: rows.length, at, extra });
  } catch (e) {
    return Response.json({ ok: false, error: e instanceof Error ? e.message : "gagal" }, { status: 502 });
  }
}
