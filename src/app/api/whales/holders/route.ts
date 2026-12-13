import type { NextRequest } from "next/server";
import { cached, failure } from "@/server/cache";
import { holderReport } from "@/server/whaleIntel";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Distribusi holder token ERC-20: konsentrasi top-N dan jenis holder. Cache 2 menit. */
export async function GET(req: NextRequest) {
  const token = (req.nextUrl.searchParams.get("token") ?? "").trim();
  const chain = req.nextUrl.searchParams.get("chain") ?? "ethereum";
  if (!/^0x[a-fA-F0-9]{40}$/.test(token)) return Response.json({ error: "Alamat kontrak token tidak valid" }, { status: 400 });
  try {
    const r = await cached(`whales:holders:${chain}:${token.toLowerCase()}`, 120_000, () => holderReport(token, chain));
    return Response.json({ ...r.value, at: r.at, stale: r.stale });
  } catch (e) {
    return failure(e);
  }
}
