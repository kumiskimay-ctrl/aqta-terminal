import type { Confluence } from "./WhaleVerdictCard";
import type { holderReport, smartMoneyBoard, topMovements, coinFlows, exchangeFlows, walletReport, WhaleVerdict } from "@/server/whaleIntel";

export type WalletData = Awaited<ReturnType<typeof walletReport>> & { at: number; stale: boolean };
export type HolderData = Awaited<ReturnType<typeof holderReport>> & { at: number; stale: boolean };
export interface BoardData {
  at: number;
  top: Awaited<ReturnType<typeof topMovements>>;
  smart: Awaited<ReturnType<typeof smartMoneyBoard>> | null;
  coins: ReturnType<typeof coinFlows>;
  exchange: ReturnType<typeof exchangeFlows>;
}
export type IntelData = WhaleVerdict & { quant: { decision: string; score: number; regime: string; price: number } | null; confluence: Confluence };
