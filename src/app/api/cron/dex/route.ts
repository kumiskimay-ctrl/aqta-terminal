import type { NextRequest } from "next/server";
import { cronAuthorized } from "@/server/cronAuth";
import { put } from "@/server/cache";
import { loadPools, poolKey, type Kind } from "@/app/api/dex/pools/route";

/**
 * Menyegarkan daftar pool DEX yang paling sering dibuka ke Redis, sekali untuk semua pengguna.
 * 6 daftar inti + 4 daftar bergilir x 2 halaman = 20 panggilan, di bawah batas gratis GeckoTerminal (±30/menit). Aman dipanggil berulang.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CORE: [Kind, string][] = [["trending", "all"], ["new", "all"], ["trending", "solana"], ["trending", "eth"], ["trending", "base"], ["trending", "bsc"]];
const CHAINS = ["solana", "eth", "base", "bsc", "arbitrum", "ton", "tron", "polygon_pos", "avax", "sui-network", "hyperevm"];
/** Daftar lain digilir beberapa per putaran supaya semuanya terisi tanpa melewati batas gratis. */
const ROTATING: [Kind, string][] = CHAINS.flatMap((n) => [["top", n], ["new", n], ...(CORE.some(([, c]) => c === n) ? [] : [["trending", n] as [Kind, string]])] as [Kind, string][]);
const PER_RUN = 4;

function jobsNow(now = Date.now()): [Kind, string][] {
  const slot = Math.floor(now / (5 * 60_000));
  const start = (slot * PER_RUN) % ROTATING.length;
  return [...CORE, ...Array.from({ length: PER_RUN }, (_, i) => ROTATING[(start + i) % ROTATING.length])];
}

export async function GET(req: NextRequest) {
  if (!cronAuthorized(req)) return Response.json({ error: "Tidak diizinkan." }, { status: 401 });
  const out: { list: string; pools?: number; error?: string }[] = [];
  for (const [kind, net] of jobsNow()) {
    const list = `${kind}:${net}`;
    try {
      const v = await loadPools(kind, net);
      await put(poolKey(kind, net), v);
      out.push({ list, pools: v.pools.length });
    } catch (e) {
      out.push({ list, error: e instanceof Error ? e.message.slice(0, 120) : "gagal" });
    }
  }
  const ok = out.filter((o) => o.pools != null).length;
  return Response.json({ status: ok ? "ok" : "error", ok, total: out.length, out, at: Date.now() }, { status: ok ? 200 : 502 });
}
