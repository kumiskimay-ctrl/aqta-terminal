import type { NextRequest } from "next/server";
import { isSnapChain, readSnapshot, StoreError } from "@/server/flowSnapshot";

/** Hanya membaca snapshot bersama yang disimpan cron. Tidak pernah memanggil Blockscout. */
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const chain = req.nextUrl.searchParams.get("chain") ?? "ethereum";
  if (!isSnapChain(chain)) return Response.json({ error: "Chain tidak didukung." }, { status: 400 });
  try {
    const snap = await readSnapshot(chain);
    if (!snap) return Response.json({ error: `Snapshot ${chain} belum dibuat. Jalankan workflow GitHub Actions "onchain-cron" (Run workflow), lalu muat ulang.` }, { status: 503 });
    return Response.json(snap, { headers: { "cache-control": "private, max-age=30" } });
  } catch (error) {
    const message = error instanceof StoreError ? error.message : "Penyimpanan snapshot tidak dapat dihubungi.";
    return Response.json({ error: message }, { status: 502 });
  }
}
