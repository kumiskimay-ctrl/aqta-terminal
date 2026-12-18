import type { NextRequest } from "next/server";
import { isEvmAddress } from "@/lib/assets";
import { analyzeCached, type RadarAnalysisResult, type RadarData, radarCached } from "@/server/flowRadar";
import { FLOW_CHAINS, FlowError, withDeadline } from "@/server/onchainFlow";

/**
 * Radar wallet besar, dua tahap supaya cepat:
 *  - GET ?chain=ethereum                 -> daftar wallet besar (1-3 detik)
 *  - GET ?chain=ethereum&address=0x...   -> analisis pergerakan 24 jam satu wallet
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export type OnChainRadar = RadarData & { stale: boolean };
export type OnChainRadarAnalysis = RadarAnalysisResult & { stale: boolean };

const json = (body: unknown, status = 200) => Response.json(body, { status });

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const chain = q.get("chain") ?? "ethereum";
  const address = q.get("address");
  if (!FLOW_CHAINS.some((c) => c.id === chain)) return json({ error: "Chain tidak didukung." }, 400);
  if (address != null && !isEvmAddress(address)) return json({ error: "Alamat EVM tidak valid." }, 400);
  try {
    if (address) {
      const { value, stale } = await withDeadline(analyzeCached(chain, address.toLowerCase()), 40_000);
      return json({ ...value, stale } satisfies OnChainRadarAnalysis);
    }
    const { value, stale } = await withDeadline(radarCached(chain), 40_000);
    return json({ ...value, stale } satisfies OnChainRadar);
  } catch (error) {
    if (error instanceof FlowError) return json({ error: error.message }, error.status);
    const message = error instanceof Error ? error.message : "sumber data gagal dihubungi";
    if (/429/.test(message)) return json({ error: "API explorer sedang membatasi permintaan (rate limit). Tunggu sekitar 1 menit lalu Refresh." }, 429);
    return json({ error: `Gagal memindai wallet besar: ${message}` }, 502);
  }
}
