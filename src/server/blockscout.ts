import { getJson } from "./cache";

/** Explorer Blockscout (gratis, tanpa kunci) untuk chain EVM utama. Termasuk label alamat (tag) publik. */
export const SCOUTS = [
  { id: "ethereum", name: "Ethereum", host: "https://eth.blockscout.com", native: "ETH", explorer: "https://etherscan.io", rpc: "https://ethereum-rpc.publicnode.com", gecko: "ethereum" },
  { id: "base", name: "Base", host: "https://base.blockscout.com", native: "ETH", explorer: "https://basescan.org", rpc: "https://base-rpc.publicnode.com", gecko: "ethereum" },
  { id: "arbitrum", name: "Arbitrum", host: "https://arbitrum.blockscout.com", native: "ETH", explorer: "https://arbiscan.io", rpc: "https://arbitrum-one-rpc.publicnode.com", gecko: "ethereum" },
  { id: "optimism", name: "Optimism", host: "https://optimism.blockscout.com", native: "ETH", explorer: "https://optimistic.etherscan.io", rpc: "https://optimism-rpc.publicnode.com", gecko: "ethereum" },
  { id: "polygon", name: "Polygon", host: "https://polygon.blockscout.com", native: "POL", explorer: "https://polygonscan.com", rpc: "https://polygon-bor-rpc.publicnode.com", gecko: "polygon-ecosystem-token" },
] as const;

export type ScoutId = (typeof SCOUTS)[number]["id"];

export interface ScoutAddress {
  hash: string;
  coin_balance: string | null;
  exchange_rate: string | null;
  is_contract: boolean;
  is_scam?: boolean;
  ens_domain_name: string | null;
  name: string | null;
  metadata?: { tags?: { name: string; tagType: string; meta?: { main_entity?: string } }[] } | null;
  token?: { name: string; symbol: string; type: string } | null;
}

export interface ScoutToken {
  token: { address_hash: string; name: string; symbol: string; decimals: string | null; exchange_rate: string | null; icon_url: string | null; reputation?: string; type: string };
  value: string;
}

export interface ScoutTx {
  hash: string;
  timestamp: string;
  from: { hash: string; metadata?: ScoutAddress["metadata"]; ens_domain_name?: string | null };
  to: { hash: string; metadata?: ScoutAddress["metadata"]; ens_domain_name?: string | null } | null;
  value: string;
  fee?: { value: string };
  status: string | null;
  method: string | null;
  transaction_types?: string[];
  block_number?: number;
  exchange_rate?: string | null;
  token_transfers?: { token: { symbol: string; decimals: string | null; exchange_rate?: string | null }; total: { value?: string; decimals?: string | null } | null; from: { hash: string }; to: { hash: string } }[] | null;
  gas_used?: string;
  confirmations?: number;
  decoded_input?: { method_call?: string } | null;
}

export const scout = <T,>(host: string, path: string) => getJson<T>(`${host}/api/v2${path}`);

export function tagsOf(meta: ScoutAddress["metadata"] | undefined): string[] {
  return (meta?.tags ?? []).filter((t) => t.tagType === "name" || t.tagType === "generic").map((t) => t.name);
}

export function units(raw: string | null | undefined, decimals: number | string | null | undefined): number {
  if (!raw) return 0;
  const d = Number(decimals ?? 18);
  try {
    const big = BigInt(raw);
    const scale = 10n ** BigInt(Math.max(d - 6, 0));
    return Number(big / scale) / 10 ** Math.min(d, 6);
  } catch {
    return Number(raw) / 10 ** d;
  }
}
