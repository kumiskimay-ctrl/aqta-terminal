import type { NextRequest } from "next/server";
import { cached, failure } from "@/server/cache";
import { walletReport } from "@/server/whaleIntel";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Pelacak wallet EVM: portofolio, swap terverifikasi, PnL, win rate, lawan transaksi. Cache 3 menit. */
export async function GET(req: NextRequest) {
  const address = (req.nextUrl.searchParams.get("address") ?? "").trim();
  const chain = req.nextUrl.searchParams.get("chain") ?? "ethereum";
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) return Response.json({ error: "Alamat EVM tidak valid (0x + 40 hex)" }, { status: 400 });
  try {
    const r = await cached(`whales:wallet:${chain}:${address.toLowerCase()}`, 180_000, () => walletReport(address, chain));
    return Response.json({ ...r.value, at: r.at, stale: r.stale });
  } catch (e) {
    return failure(e);
  }
}
