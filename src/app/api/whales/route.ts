import { ensureWhaleWatcher, whaleSnapshot, type WhaleEvent, type WhalePosition } from "@/server/whales";

/** Feed whale: posisi Hyperliquid, trade besar OKX/Coinbase, transfer on-chain besar. */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export interface WhaleData {
  at: number;
  stale: boolean;
  events: WhaleEvent[];
  positions: WhalePosition[];
  whales: number;
  errors: Record<string, string>;
  warming: boolean;
}

export async function GET() {
  await ensureWhaleWatcher();
  return Response.json({ ...whaleSnapshot(), at: Date.now(), stale: false } satisfies WhaleData);
}
