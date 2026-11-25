import type { NextRequest } from "next/server";
import { isEvmAddress } from "@/lib/assets";
import { labelOf } from "@/lib/labels";
import { SCOUTS, scout, tagsOf, units, type ScoutAddress, type ScoutToken } from "@/server/blockscout";
import { cached, failure, getJson } from "@/server/cache";
import { GECKO, geckoHeaders, rpc } from "@/server/sources";

/**
 * Portofolio ala DeBank: SEMUA token ERC-20 bernilai di Ethereum, Base, Arbitrum, Optimism, Polygon (Blockscout)
 * + BNB Chain (RPC publik, token utama). Token spam/scam disaring. Cache 2 menit.
 */
export const dynamic = "force-dynamic";

export interface Holding {
  chain: string;
  symbol: string;
  name: string;
  address: string | null;
  amount: number;
  price: number | null;
  usd: number | null;
  icon: string | null;
}
export interface PortfolioData {
  at: number;
  stale: boolean;
  address: string;
  labels: string[];
  ens: string | null;
  isContract: boolean;
  totalUsd: number;
  chains: { id: string; name: string; usd: number; ok: boolean }[];
  holdings: Holding[];
}

const BSC_TOKENS = [
  { symbol: "USDT", address: "0x55d398326f99059fF775485246999027B3197955", decimals: 18, gecko: "tether" },
  { symbol: "USDC", address: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d", decimals: 18, gecko: "usd-coin" },
  { symbol: "BTCB", address: "0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c", decimals: 18, gecko: "bitcoin" },
  { symbol: "ETH", address: "0x2170Ed0880ac9A755fd29B2688956BD959F933F8", decimals: 18, gecko: "ethereum" },
  { symbol: "CAKE", address: "0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82", decimals: 18, gecko: "pancakeswap-token" },
  { symbol: "FDUSD", address: "0xc5f0f7b66764F6ec8C8Dff7BA683102295E16409", decimals: 18, gecko: "first-digital-usd" },
];

async function bsc(address: string): Promise<Holding[]> {
  const RPC = "https://bsc-rpc.publicnode.com";
  const prices = await cached("bsc:prices", 120_000, () =>
    getJson<Record<string, { usd: number }>>(`${GECKO}/simple/price?ids=binancecoin,${BSC_TOKENS.map((t) => t.gecko).join(",")}&vs_currencies=usd`, { headers: geckoHeaders() }),
  );
  const p = prices.value;
  const native = units(BigInt(await rpc<string>(RPC, "eth_getBalance", [address, "latest"])).toString(), 18);
  const data = (a: string) => `0x70a08231000000000000000000000000${a.slice(2).toLowerCase()}`;
  const toks = await Promise.all(
    BSC_TOKENS.map(async (t) => {
      const raw = await rpc<string>(RPC, "eth_call", [{ to: t.address, data: data(address) }, "latest"]).catch(() => "0x0");
      const amount = units(BigInt(raw === "0x" ? "0x0" : raw).toString(), t.decimals);
      const price = p[t.gecko]?.usd ?? null;
      return { chain: "BNB Chain", symbol: t.symbol, name: t.symbol, address: t.address, amount, price, usd: price != null ? amount * price : null, icon: null };
    }),
  );
  const bnb = p.binancecoin?.usd ?? null;
  return [{ chain: "BNB Chain", symbol: "BNB", name: "BNB", address: null, amount: native, price: bnb, usd: bnb != null ? native * bnb : null, icon: null }, ...toks].filter((h) => h.amount > 0);
}

export async function GET(req: NextRequest) {
  const address = req.nextUrl.searchParams.get("address") ?? "";
  if (!isEvmAddress(address)) return Response.json({ error: "Alamat EVM tidak valid" }, { status: 400 });
  try {
    const { value, at, stale } = await cached(`pf:${address.toLowerCase()}`, 120_000, async () => {
      const labels = new Set<string>();
      const own = labelOf(address);
      if (own) labels.add(own.name);
      let ens: string | null = null;
      let isContract = false;
      const chainResults = await Promise.allSettled(
        SCOUTS.map(async (c) => {
          const tokensNative: Holding[] = [];
          const [info, tokens] = await Promise.all([
            scout<ScoutAddress>(c.host, `/addresses/${address}`).catch(() => null),
            // Alamat super besar (bursa) sering timeout di /tokens; /token-balances jauh lebih ringan.
            scout<{ items: ScoutToken[] }>(c.host, `/addresses/${address}/tokens?type=ERC-20`).catch(() =>
              scout<ScoutToken[]>(c.host, `/addresses/${address}/token-balances`).then(
                (rows) => ({ items: rows.filter((r) => r.token.type === "ERC-20") }),
                () => ({ items: [] as ScoutToken[] }),
              ),
            ),
          ]);
          if (!info) {
            // Fallback saldo native lewat RPC publik + harga CoinGecko.
            const [bal, px] = await Promise.all([
              rpc<string>(c.rpc, "eth_getBalance", [address, "latest"]).catch(() => null),
              cached("native:prices", 120_000, () =>
                getJson<Record<string, { usd: number }>>(`${GECKO}/simple/price?ids=ethereum,polygon-ecosystem-token&vs_currencies=usd`, { headers: geckoHeaders() }),
              ).then((r) => r.value, () => ({}) as Record<string, { usd: number }>),
            ]);
            if (bal) {
              const amount = units(BigInt(bal).toString(), 18);
              const price = px[c.gecko]?.usd ?? null;
              if (amount > 0) tokensNative.push({ chain: c.name, symbol: c.native, name: c.native, address: null, amount, price, usd: price != null ? amount * price : null, icon: null });
            }
          }
          if (info) {
            tagsOf(info.metadata).forEach((t) => labels.add(t));
            ens ??= info.ens_domain_name;
            isContract ||= info.is_contract;
          }
          const out: Holding[] = [...tokensNative];
          const nativeAmt = units(info?.coin_balance, 18);
          const nativePx = info?.exchange_rate ? Number(info.exchange_rate) : null;
          if (nativeAmt > 0) out.push({ chain: c.name, symbol: c.native, name: c.native, address: null, amount: nativeAmt, price: nativePx, usd: nativePx != null ? nativeAmt * nativePx : null, icon: null });
          for (const t of tokens.items) {
            if (t.token.reputation && t.token.reputation !== "ok") continue;
            const amount = units(t.value, t.token.decimals);
            if (amount <= 0) continue;
            const price = t.token.exchange_rate ? Number(t.token.exchange_rate) : null;
            out.push({ chain: c.name, symbol: t.token.symbol, name: t.token.name, address: t.token.address_hash, amount, price, usd: price != null ? amount * price : null, icon: t.token.icon_url });
          }
          return out;
        }),
      );
      const bscResult = await bsc(address).then(
        (h) => ({ ok: true, h }),
        () => ({ ok: false, h: [] as Holding[] }),
      );
      const holdings = [...chainResults.flatMap((r) => (r.status === "fulfilled" ? r.value : [])), ...bscResult.h].sort((a, b) => (b.usd ?? 0) - (a.usd ?? 0));
      const chains = [
        ...SCOUTS.map((c, i) => ({ id: c.id, name: c.name, ok: chainResults[i].status === "fulfilled", usd: holdings.filter((h) => h.chain === c.name).reduce((a, h) => a + (h.usd ?? 0), 0) })),
        { id: "bsc", name: "BNB Chain", ok: bscResult.ok, usd: bscResult.h.reduce((a, h) => a + (h.usd ?? 0), 0) },
      ];
      return {
        address,
        labels: [...labels],
        ens,
        isContract,
        totalUsd: holdings.reduce((a, h) => a + (h.usd ?? 0), 0),
        chains,
        holdings: holdings.slice(0, 300),
      };
    });
    return Response.json({ ...value, at, stale } satisfies PortfolioData);
  } catch (error) {
    return failure(error);
  }
}
