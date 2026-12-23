import { put } from "@/server/cache";
import { cronAuthorized } from "@/server/cronAuth";
import { loadMarkets, MARKETS_KEY } from "@/server/markets";

/** Penjadwal (GitHub Actions tiap 5 menit) menyegarkan daftar pasar ke Redis. Gagal: salinan lama dibiarkan. */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  if (!cronAuthorized(req)) return Response.json({ error: "tidak berwenang" }, { status: 401 });
  try {
    const rows = await loadMarkets();
    if (rows.length < 50) throw new Error(`hanya ${rows.length} koin, tidak disimpan`);
    const at = await put(MARKETS_KEY, rows);
    return Response.json({ ok: true, coins: rows.length, at });
  } catch (e) {
    return Response.json({ ok: false, error: e instanceof Error ? e.message : "gagal" }, { status: 502 });
  }
}
