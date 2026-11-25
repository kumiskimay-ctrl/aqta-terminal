import { cached, failure, getJson, settled } from "@/server/cache";
import { GECKO, geckoHeaders, rpc } from "@/server/sources";

/** Pita data global: market cap total, dominasi, Fear & Greed, biaya BTC, gas ETH. Cache 2 menit. */
export const dynamic = "force-dynamic";

export interface GlobalData {
  at: number;
  stale: boolean;
  mcap: number | null;
  mcapCh24h: number | null;
  volume: number | null;
  btcDom: number | null;
  ethDom: number | null;
  coins: number | null;
  fng: { value: number; label: string } | null;
  btcFee: number | null;
  ethGwei: number | null;
}

export async function GET() {
  try {
    const { value, at, stale } = await cached("global", 120_000, async () => {
      const [g, f, fee, gas] = await Promise.allSettled([
        getJson<{
          data: {
            total_market_cap: { usd: number };
            total_volume: { usd: number };
            market_cap_percentage: Record<string, number>;
            market_cap_change_percentage_24h_usd: number;
            active_cryptocurrencies: number;
          };
        }>(`${GECKO}/global`, { headers: geckoHeaders() }),
        getJson<{ data: { value: string; value_classification: string }[] }>("https://api.alternative.me/fng/?limit=1"),
        getJson<{ halfHourFee: number }>("https://mempool.space/api/v1/fees/recommended"),
        rpc<string>("https://ethereum-rpc.publicnode.com", "eth_gasPrice"),
      ]);
      const d = settled(g)?.data;
      const fg = settled(f)?.data?.[0];
      const gp = settled(gas);
      if (!d && !fg) throw new Error("CoinGecko dan alternative.me tidak terjangkau");
      return {
        mcap: d?.total_market_cap.usd ?? null,
        mcapCh24h: d?.market_cap_change_percentage_24h_usd ?? null,
        volume: d?.total_volume.usd ?? null,
        btcDom: d?.market_cap_percentage.btc ?? null,
        ethDom: d?.market_cap_percentage.eth ?? null,
        coins: d?.active_cryptocurrencies ?? null,
        fng: fg ? { value: Number(fg.value), label: fg.value_classification } : null,
        btcFee: settled(fee)?.halfHourFee ?? null,
        ethGwei: gp ? Number(BigInt(gp)) / 1e9 : null,
      };
    });
    return Response.json({ ...value, at, stale } satisfies GlobalData);
  } catch (error) {
    return failure(error);
  }
}
