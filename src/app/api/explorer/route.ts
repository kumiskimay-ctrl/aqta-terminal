import type { NextRequest } from "next/server";
import { isEvmAddress } from "@/lib/assets";
import { labelOf } from "@/lib/labels";
import { SCOUTS, scout, tagsOf, units, type ScoutAddress, type ScoutTx } from "@/server/blockscout";
import { cached, failure, getJson } from "@/server/cache";
import { GECKO, geckoHeaders, rpc } from "@/server/sources";

/**
 * Explorer multi-chain ala BscScan/Etherscan: tempel hash transaksi atau alamat.
 * Ethereum, Base, Arbitrum, Optimism, Polygon via Blockscout; BNB Chain via RPC publik. Cache 1 menit.
 */
export const dynamic = "force-dynamic";

export interface TxView {
  chain: string;
  hash: string;
  status: "sukses" | "gagal" | "pending";
  time: number | null;
  block: number | null;
  from: string;
  fromLabel: string | null;
  to: string | null;
  toLabel: string | null;
  value: number;
  symbol: string;
  usd: number | null;
  fee: number | null;
  method: string | null;
  transfers: { symbol: string; amount: number; usd: number | null; from: string; to: string }[];
  link: string;
}

export interface AddressView {
  address: string;
  labels: string[];
  ens: string | null;
  isContract: boolean;
  token: { name: string; symbol: string; type: string } | null;
  chains: { chain: string; balance: number; symbol: string; usd: number | null; txs: number | null }[];
  recent: TxView[];
}

type ExplorerResult = { kind: "tx"; tx: TxView } | { kind: "address"; address: AddressView } | { kind: "none"; message: string };
export type ExplorerData = { at: number; stale: boolean } & ExplorerResult;

const label = (a: string | null | undefined, meta?: ScoutAddress["metadata"]) => (a ? (labelOf(a)?.name ?? tagsOf(meta)[0] ?? null) : null);

function txFromScout(chain: (typeof SCOUTS)[number], t: ScoutTx): TxView {
  const value = units(t.value, 18);
  const rate = t.exchange_rate ? Number(t.exchange_rate) : null;
  return {
    chain: chain.name,
    hash: t.hash,
    status: t.status === "ok" ? "sukses" : t.status === "error" ? "gagal" : "pending",
    time: t.timestamp ? Date.parse(t.timestamp) : null,
    block: t.block_number ?? null,
    from: t.from.hash,
    fromLabel: label(t.from.hash, t.from.metadata) ?? t.from.ens_domain_name ?? null,
    to: t.to?.hash ?? null,
    toLabel: label(t.to?.hash, t.to?.metadata) ?? t.to?.ens_domain_name ?? null,
    value,
    symbol: chain.native,
    usd: rate != null ? value * rate : null,
    fee: t.fee ? units(t.fee.value, 18) : null,
    method: t.method ?? t.decoded_input?.method_call ?? null,
    transfers: (t.token_transfers ?? []).slice(0, 20).map((x) => {
      const amount = units(x.total?.value ?? "0", x.total?.decimals ?? x.token.decimals);
      const px = x.token.exchange_rate ? Number(x.token.exchange_rate) : null;
      return { symbol: x.token.symbol, amount, usd: px != null ? amount * px : null, from: x.from.hash, to: x.to.hash };
    }),
    link: `${chain.explorer}/tx/${t.hash}`,
  };
}

async function bscTx(hash: string): Promise<TxView | null> {
  const RPC = "https://bsc-rpc.publicnode.com";
  const tx = await rpc<{ from: string; to: string | null; value: string; blockNumber: string | null; input: string } | null>(RPC, "eth_getTransactionByHash", [hash]);
  if (!tx) return null;
  const rc = await rpc<{ status: string; gasUsed: string; effectiveGasPrice: string } | null>(RPC, "eth_getTransactionReceipt", [hash]);
  const value = units(BigInt(tx.value).toString(), 18);
  return {
    chain: "BNB Chain",
    hash,
    status: !rc ? "pending" : rc.status === "0x1" ? "sukses" : "gagal",
    time: null,
    block: tx.blockNumber ? Number(BigInt(tx.blockNumber)) : null,
    from: tx.from,
    fromLabel: labelOf(tx.from)?.name ?? null,
    to: tx.to,
    toLabel: labelOf(tx.to)?.name ?? null,
    value,
    symbol: "BNB",
    usd: null,
    fee: rc ? units((BigInt(rc.gasUsed) * BigInt(rc.effectiveGasPrice)).toString(), 18) : null,
    method: tx.input && tx.input !== "0x" ? tx.input.slice(0, 10) : null,
    transfers: [],
    link: `https://bscscan.com/tx/${hash}`,
  };
}

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  try {
    const { value, at, stale } = await cached(`ex:${q.toLowerCase()}`, 60_000, async (): Promise<ExplorerResult> => {
      if (/^0x[0-9a-fA-F]{64}$/.test(q)) {
        const hits = await Promise.allSettled(SCOUTS.map((c) => scout<ScoutTx>(c.host, `/transactions/${q}`).then((t) => txFromScout(c, t))));
        const found = hits.find((h) => h.status === "fulfilled");
        if (found && found.status === "fulfilled") return { kind: "tx", tx: found.value };
        const b = await bscTx(q).catch(() => null);
        if (b) return { kind: "tx", tx: b };
        return { kind: "none", message: "Transaksi tidak ditemukan di Ethereum, Base, Arbitrum, Optimism, Polygon, atau BNB Chain." };
      }
      if (isEvmAddress(q)) {
        const prices = await getJson<Record<string, { usd: number }>>(`${GECKO}/simple/price?ids=ethereum,polygon-ecosystem-token,binancecoin&vs_currencies=usd`, {
          headers: geckoHeaders(),
        }).catch(() => ({}) as Record<string, { usd: number }>);
        const per = await Promise.allSettled(
          SCOUTS.map(async (c) => {
            const [info, counters, bal, nonce] = await Promise.all([
              scout<ScoutAddress>(c.host, `/addresses/${q}`).catch(() => null),
              scout<{ transactions_count: string }>(c.host, `/addresses/${q}/counters`).catch(() => null),
              rpc<string>(c.rpc, "eth_getBalance", [q, "latest"]).catch(() => null),
              rpc<string>(c.rpc, "eth_getTransactionCount", [q, "latest"]).catch(() => null),
            ]);
            if (!info && bal == null) throw new Error("tidak terjangkau");
            const counted = counters ? Number(counters.transactions_count) : 0;
            return { c, info, bal, txs: counted || (nonce ? Number(BigInt(nonce)) : null) };
          }),
        );
        const ok = per.flatMap((p) => (p.status === "fulfilled" ? [p.value] : []));
        const labels = new Set<string>();
        const own = labelOf(q);
        if (own) labels.add(own.name);
        ok.forEach(({ info }) => tagsOf(info?.metadata).forEach((t) => labels.add(t)));
        // Riwayat transaksi: coba chain dengan aktivitas terbanyak dulu, lalu sisanya.
        const order = [...ok].sort((a, b) => (b.txs ?? 0) - (a.txs ?? 0));
        let recent: TxView[] = [];
        for (const o of order) {
          recent = await scout<{ items: ScoutTx[] }>(o.c.host, `/addresses/${q}/transactions`)
            .then((r) => r.items.slice(0, 25).map((t) => txFromScout(o.c, t)))
            .catch(() => []);
          if (recent.length) break;
        }
        const bscBal = await rpc<string>("https://bsc-rpc.publicnode.com", "eth_getBalance", [q, "latest"]).catch(() => null);
        return {
          kind: "address",
          address: {
            address: q,
            labels: [...labels],
            ens: ok.find((o) => o.info?.ens_domain_name)?.info?.ens_domain_name ?? null,
            isContract: ok.some((o) => o.info?.is_contract),
            token: ok.find((o) => o.info?.token)?.info?.token ?? null,
            chains: [
              ...ok.map(({ c, info, bal, txs }) => {
                const amount = info?.coin_balance != null ? units(info.coin_balance, 18) : bal ? units(BigInt(bal).toString(), 18) : 0;
                const rate = info?.exchange_rate ? Number(info.exchange_rate) : (prices[c.gecko]?.usd ?? null);
                return { chain: c.name, balance: amount, symbol: c.native, usd: rate != null ? amount * rate : null, txs };
              }),
              ...(bscBal
                ? (() => {
                    const amount = units(BigInt(bscBal).toString(), 18);
                    const px = prices.binancecoin?.usd ?? null;
                    return [{ chain: "BNB Chain", balance: amount, symbol: "BNB", usd: px != null ? amount * px : null, txs: null }];
                  })()
                : []),
            ],
            recent,
          },
        };
      }
      return { kind: "none", message: "Masukkan alamat 0x (40 karakter) atau hash transaksi 0x (64 karakter)." };
    });
    return Response.json({ ...value, at, stale } as ExplorerData);
  } catch (error) {
    return failure(error);
  }
}
