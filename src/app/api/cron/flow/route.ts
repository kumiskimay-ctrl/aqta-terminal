import type { NextRequest } from "next/server";
import { cronAuthorized } from "@/server/cronAuth";
import { ensureFlow } from "@/server/flowDaily";
import { ensureSmartMoney } from "@/server/idxBrokerDaily";

/**
 * Ringkasan Saham IDX (arus asing) harian ke Redis. Tanpa LLM. Satu panggilan ±45 detik; ulangi sampai `building` = false.
 * Aman dipanggil berulang: tanggal yang sudah tersimpan atau libur dilewati.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  if (!cronAuthorized(req)) return Response.json({ error: "Tidak diizinkan." }, { status: 401 });
  const status = await ensureFlow({ deadline: Date.now() + 50_000, force: true });
  const smart = await ensureSmartMoney({ force: true }).catch((e: Error) => ({ ok: false, error: e.message }));
  return Response.json({ ...status, smartMoney: smart, ai: "tidak dipakai (0 token)" }, { status: status.ok ? 200 : 502 });
}
