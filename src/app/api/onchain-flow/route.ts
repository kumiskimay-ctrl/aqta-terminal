import type { NextRequest } from "next/server";
import { isEvmAddress } from "@/lib/assets";
import type { FlowAsset, FlowGraph, FlowParams, FlowWindow } from "@/lib/onchainFlow";
import { cached } from "@/server/cache";
import { FLOW_CHAINS, FlowError, flowReport, withDeadline } from "@/server/onchainFlow";

/**
 * On-Chain Flow: graf aliran dana multi-hop dari data transaksi asli (Blockscout / Etherscan v2).
 * Cache 20 detik supaya polling "Live Update" tidak membebani API gratis.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export type OnChainFlowData = FlowGraph & { at: number; stale: boolean };

const WINDOW_IDS: FlowWindow[] = ["24h", "7d", "30d"];
const ASSETS: FlowAsset[] = ["all", "native", "erc20"];

function fail(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const address = (q.get("address") ?? "").trim();
  const chain = q.get("chain") ?? "ethereum";
  const window = (q.get("window") ?? "7d") as FlowWindow;
  const asset = (q.get("asset") ?? "all") as FlowAsset;
  const depth = Number(q.get("depth") ?? 2);
  const minUsd = Number(q.get("min") ?? 0);

  if (!isEvmAddress(address)) return fail("Alamat EVM tidak valid. Format: 0x diikuti 40 karakter heksadesimal.", 400);
  if (!FLOW_CHAINS.some((c) => c.id === chain)) return fail("Chain tidak didukung.", 400);
  if (!WINDOW_IDS.includes(window) || !ASSETS.includes(asset) || ![1, 2, 3].includes(depth) || !Number.isFinite(minUsd) || minUsd < 0) return fail("Parameter filter tidak valid.", 400);

  const params: FlowParams = { address: address.toLowerCase(), chain, window, depth: depth as 1 | 2 | 3, asset, minUsd };
  try {
    const { value, at, stale } = await cached(`flow:${chain}:${params.address}:${window}:${depth}:${asset}:${minUsd}`, 20_000, () => withDeadline(flowReport(params), 50_000));
    return Response.json({ ...value, at, stale } satisfies OnChainFlowData);
  } catch (error) {
    if (error instanceof FlowError) return fail(error.message, error.status);
    const message = error instanceof Error ? error.message : "sumber data gagal dihubungi";
    if (/429/.test(message)) return fail("API explorer sedang membatasi permintaan (rate limit). Tunggu sekitar 1 menit lalu tekan Refresh.", 429);
    return fail(`Gagal memuat data on-chain: ${message}`, 502);
  }
}
