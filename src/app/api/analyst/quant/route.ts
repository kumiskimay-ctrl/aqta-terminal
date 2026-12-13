import type { NextRequest } from "next/server";
import { quantReport } from "@/server/quant";
import { cached, failure } from "@/server/cache";
import { confluence, whaleVerdict } from "@/server/whaleIntel";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Quant Research: model multi-faktor tervalidasi walk-forward (cache 5 menit) + lapisan Whale Intelligence
 * yang dihitung segar tiap permintaan. Lapisan whale menambah konfluensi dan peringatan, tetapi tidak
 * mengubah skor tervalidasi karena datanya tidak punya riwayat dalam untuk walk-forward.
 */
export async function GET(req: NextRequest) {
  const coin = (req.nextUrl.searchParams.get("coin") ?? "BTC").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/USDT$/, "");
  if (!/^[A-Z0-9]{1,15}$/.test(coin)) return Response.json({ error: "Koin tidak valid" }, { status: 400 });
  try {
    const r = await cached(`analyst:quant:${coin}`, 300_000, () => quantReport(coin));
    const whale = await Promise.race([
      whaleVerdict(coin, r.value.ctx),
      new Promise<null>((res) => setTimeout(() => res(null), 15_000)),
    ]).catch(() => null);
    return Response.json({ ...r.value, at: r.at, stale: r.stale, whale, confluence: whale ? confluence(r.value.decision, whale) : null });
  } catch (e) {
    return failure(e);
  }
}
