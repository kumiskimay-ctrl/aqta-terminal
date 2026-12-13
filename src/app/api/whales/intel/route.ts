import type { NextRequest } from "next/server";
import { cached, failure } from "@/server/cache";
import { quantReport } from "@/server/quant";
import { confluence, whaleVerdict } from "@/server/whaleIntel";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Verdict whale → pasar untuk satu koin, dengan konteks pasar dari Quant (cache bersama) dan konfluensi. */
export async function GET(req: NextRequest) {
  const coin = (req.nextUrl.searchParams.get("coin") ?? "BTC").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/USDT$/, "");
  if (!/^[A-Z0-9]{1,15}$/.test(coin)) return Response.json({ error: "Koin tidak valid" }, { status: 400 });
  try {
    const q = await cached(`analyst:quant:${coin}`, 300_000, () => quantReport(coin)).catch(() => null);
    const w = await whaleVerdict(coin, q?.value.ctx ?? null);
    return Response.json({ ...w, quant: q ? { decision: q.value.decision, score: q.value.score, regime: q.value.regime, price: q.value.price } : null, confluence: q ? confluence(q.value.decision, w) : null });
  } catch (e) {
    return failure(e);
  }
}
