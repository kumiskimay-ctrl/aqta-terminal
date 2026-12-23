import type { WalletChain, WalletData, WalletToken, WalletTx } from "@/lib/types";
import { cached, failure, getJson } from "@/server/cache";
import { GECKO, geckoHeaders } from "@/server/sources";

/**
 * Saldo wallet EVM lewat RPC publik (tanpa kunci): koin native dan token utama di tiap chain.
 * Riwayat transaksi butuh ETHERSCAN_API_KEY (gratis, satu kunci untuk semua chain lewat API v2).
 */
interface Chain {
  id: string;
  name: string;
  chainId: number;
  rpc: string;
  native: string;
  /** ID CoinGecko untuk harga koin native */
  gecko: string;
  tokens: { symbol: string; address: string; decimals: number; gecko?: string; usd?: number }[];
}

const CHAINS: Chain[] = [
  {
    id: "ethereum", name: "Ethereum", chainId: 1, rpc: "https://ethereum-rpc.publicnode.com", native: "ETH", gecko: "ethereum",
    tokens: [
      { symbol: "USDT", address: "0xdAC17F958D2ee523a2206206994597C13D831ec7", decimals: 6, usd: 1 },
      { symbol: "USDC", address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", decimals: 6, usd: 1 },
      { symbol: "DAI", address: "0x6B175474E89094C44Da98b954EedeAC495271d0F", decimals: 18, usd: 1 },
      { symbol: "WBTC", address: "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599", decimals: 8, gecko: "bitcoin" },
    ],
  },
  {
    id: "bsc", name: "BNB Chain", chainId: 56, rpc: "https://bsc-rpc.publicnode.com", native: "BNB", gecko: "binancecoin",
    tokens: [
      { symbol: "USDT", address: "0x55d398326f99059fF775485246999027B3197955", decimals: 18, usd: 1 },
      { symbol: "USDC", address: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d", decimals: 18, usd: 1 },
      { symbol: "BTCB", address: "0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c", decimals: 18, gecko: "bitcoin" },
      { symbol: "ETH", address: "0x2170Ed0880ac9A755fd29B2688956BD959F933F8", decimals: 18, gecko: "ethereum" },
    ],
  },
  {
    id: "base", name: "Base", chainId: 8453, rpc: "https://base-rpc.publicnode.com", native: "ETH", gecko: "ethereum",
    tokens: [{ symbol: "USDC", address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6, usd: 1 }],
  },
  {
    id: "arbitrum", name: "Arbitrum", chainId: 42161, rpc: "https://arbitrum-one-rpc.publicnode.com", native: "ETH", gecko: "ethereum",
    tokens: [
      { symbol: "USDC", address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", decimals: 6, usd: 1 },
      { symbol: "USDT", address: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9", decimals: 6, usd: 1 },
    ],
  },
  {
    id: "polygon", name: "Polygon", chainId: 137, rpc: "https://polygon-bor-rpc.publicnode.com", native: "POL", gecko: "polygon-ecosystem-token",
    tokens: [
      { symbol: "USDC", address: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", decimals: 6, usd: 1 },
      { symbol: "USDT", address: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F", decimals: 6, usd: 1 },
    ],
  },
];

export const dynamic = "force-dynamic";

/** Hex wei -> angka desimal, cukup presisi untuk tampilan. */
function units(hex: string | undefined, decimals: number): number {
  if (!hex || hex === "0x") return 0;
  const raw = BigInt(hex);
  const scale = 10n ** BigInt(decimals);
  return Number(raw / scale) + Number(raw % scale) / Number(scale);
}

async function prices(): Promise<Map<string, number>> {
  const ids = Array.from(new Set(CHAINS.flatMap((c) => [c.gecko, ...c.tokens.flatMap((t) => (t.gecko ? [t.gecko] : []))])));
  const { value } = await cached("wallet:prices", 120_000, () =>
    getJson<Record<string, { usd: number }>>(
      `${GECKO}/simple/price?ids=${ids.join(",")}&vs_currencies=usd`,
      { headers: geckoHeaders() },
    ),
  );
  return new Map(Object.entries(value).map(([id, v]) => [id, v.usd]));
}

async function chainBalances(chain: Chain, address: string, usd: Map<string, number>): Promise<WalletChain> {
  const holder = address.slice(2).toLowerCase().padStart(64, "0");
  const calls = [
    { jsonrpc: "2.0", id: 0, method: "eth_getBalance", params: [address, "latest"] },
    { jsonrpc: "2.0", id: 1, method: "eth_getTransactionCount", params: [address, "latest"] },
    ...chain.tokens.map((t, i) => ({
      jsonrpc: "2.0",
      id: i + 2,
      method: "eth_call",
      params: [{ to: t.address, data: `0x70a08231${holder}` }, "latest"],
    })),
  ];
  try {
    const replies = await getJson<{ id: number; result?: string }[]>(chain.rpc, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(calls),
    });
    const result = new Map(replies.map((r) => [r.id, r.result]));
    const value = (amount: number, price: number | undefined) => (price === undefined ? null : amount * price);
    const nativeAmount = units(result.get(0), 18);
    const tokens = chain.tokens
      .map((t, i): WalletToken => {
        const amount = units(result.get(i + 2), t.decimals);
        return { symbol: t.symbol, amount, usd: value(amount, t.usd ?? (t.gecko ? usd.get(t.gecko) : undefined)) };
      })
      .filter((t) => t.amount > 0);
    return {
      id: chain.id,
      name: chain.name,
      ok: true,
      native: { symbol: chain.native, amount: nativeAmount, usd: value(nativeAmount, usd.get(chain.gecko)) },
      tokens,
      txCount: result.get(1) ? Number(BigInt(result.get(1) as string)) : null,
    };
  } catch {
    return { id: chain.id, name: chain.name, ok: false, native: null, tokens: [], txCount: null };
  }
}

async function history(address: string, key: string): Promise<WalletTx[]> {
  const lists = await Promise.allSettled(
    CHAINS.slice(0, 2).map(async (chain) => {
      const data = await getJson<{ result: unknown }>(
        `https://api.etherscan.io/v2/api?chainid=${chain.chainId}&module=account&action=txlist&address=${address}&page=1&offset=20&sort=desc&apikey=${key}`,
      );
      const rows = Array.isArray(data.result) ? (data.result as Record<string, string>[]) : [];
      return rows.map(
        (r): WalletTx => ({
          chain: chain.name,
          hash: r.hash,
          at: Number(r.timeStamp) * 1000,
          from: r.from,
          to: r.to,
          value: units(`0x${BigInt(r.value || "0").toString(16)}`, 18),
          symbol: chain.native,
          failed: r.isError === "1",
        }),
      );
    }),
  );
  return lists
    .flatMap((l) => (l.status === "fulfilled" ? l.value : []))
    .sort((a, b) => b.at - a.at)
    .slice(0, 30);
}

export async function GET(request: Request) {
  const address = new URL(request.url).searchParams.get("address") ?? "";
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) return Response.json({ error: "alamat EVM tidak valid" }, { status: 400 });
  try {
    const { value, at, stale } = await cached(`wallet:${address.toLowerCase()}`, 45_000, async () => {
      const usd = await prices().catch(() => new Map<string, number>());
      const key = process.env.ETHERSCAN_API_KEY;
      const [chains, txs] = await Promise.all([
        Promise.all(CHAINS.map((c) => chainBalances(c, address, usd))),
        key ? history(address, key).catch(() => []) : Promise.resolve(null),
      ]);
      if (chains.every((c) => !c.ok)) throw new Error("semua RPC publik gagal dihubungi");
      const totalUsd = chains
        .flatMap((c) => [c.native, ...c.tokens])
        .reduce((total, t) => total + (t?.usd ?? 0), 0);
      return { address, chains, totalUsd, history: txs };
    });
    return Response.json({ ...value, at, stale } satisfies WalletData);
  } catch (error) {
    return failure(error);
  }
}
