import type { NextRequest } from "next/server";
import { cached, failure } from "@/server/cache";
import { gt } from "@/server/gecko-terminal";

export const dynamic = "force-dynamic";
export type Quotes = Record<string, { price: number; liquidity: number }>;

/** Harga terkini posisi paper trade. ids = "jaringan:alamatPool", dipisah koma. */
export async function GET(req: NextRequest) {
  const ids = (req.nextUrl.searchParams.get("ids") ?? "").split(",").filter((x) => /^[a-z_-]+:[A-Za-z0-9]+$/.test(x)).slice(0, 30).sort();
  try {
    const { value } = await cached(`dexprice:${ids.join()}`, 30_000, async () => {
      const out: Quotes = {};
      for (const net of new Set(ids.map((x) => x.split(":")[0]))) {
        const pools = ids.filter((x) => x.startsWith(`${net}:`)).map((x) => x.split(":")[1]);
        const res = await gt<{ data: { attributes: { address: string; base_token_price_usd: string | null; reserve_in_usd: string | null } }[] }>(`/networks/${net}/pools/multi/${pools.join(",")}`);
        for (const { attributes: a } of res.data) out[`${net}:${a.address}`] = { price: Number(a.base_token_price_usd), liquidity: Number(a.reserve_in_usd) };
      }
      return out;
    });
    return Response.json(value);
  } catch (error) {
    return failure(error);
  }
}
