import type { NextRequest } from "next/server";
import { logAndSanitize } from "@/lib/apiError";
import { isSnapChain, readSnapshot } from "@/server/flowSnapshot";

/** Hanya membaca snapshot bersama yang disimpan cron. Tidak pernah memanggil Blockscout. */
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const chain = req.nextUrl.searchParams.get("chain") ?? "ethereum";
  if (!isSnapChain(chain)) return Response.json({ error: "Chain tidak didukung." }, { status: 400 });
  try {
    const snap = await readSnapshot(chain);
    if (!snap) return Response.json({ error: `Data ${chain} belum tersedia. Sedang disiapkan, coba lagi beberapa menit lagi.` }, { status: 503 });
    return Response.json(snap, { headers: { "cache-control": "private, max-age=30" } });
  } catch (error) {
    return Response.json({ error: logAndSanitize("onchain-flow", error, "Data aliran on-chain belum bisa dimuat. Coba lagi sebentar lagi.") }, { status: 502 });
  }
}
