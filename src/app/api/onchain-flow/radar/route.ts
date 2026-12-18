import type { NextRequest } from "next/server";
import { FLOW_CHAINS, FlowError } from "@/server/onchainFlow";
import { type RadarData, radarCached } from "@/server/flowRadar";

/** Radar wallet besar: temukan wallet berdana sangat besar lalu telusuri pergerakannya. Cache 3 menit. */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export type OnChainRadar = RadarData & { stale: boolean };

export async function GET(request: NextRequest) {
  const chain = request.nextUrl.searchParams.get("chain") ?? "ethereum";
  if (!FLOW_CHAINS.some((c) => c.id === chain)) return Response.json({ error: "Chain tidak didukung." }, { status: 400 });
  try {
    const { value, stale } = await radarCached(chain);
    return Response.json({ ...value, stale } satisfies OnChainRadar);
  } catch (error) {
    if (error instanceof FlowError) return Response.json({ error: error.message }, { status: error.status });
    const message = error instanceof Error ? error.message : "sumber data gagal dihubungi";
    if (/429/.test(message)) return Response.json({ error: "API explorer sedang membatasi permintaan (rate limit). Tunggu sekitar 1 menit lalu Refresh." }, { status: 429 });
    return Response.json({ error: `Gagal memindai wallet besar: ${message}` }, { status: 502 });
  }
}
