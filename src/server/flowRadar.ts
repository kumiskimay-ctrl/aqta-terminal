import { isEvmAddress } from "@/lib/assets";
import { labelOf } from "@/lib/labels";
import type { EntityKind } from "@/lib/onchainFlow";
import { SCOUTS, scout, units } from "./blockscout";
import { cached } from "./cache";
import { type BsAddr, entityOf, FLOW_CHAINS, flowReport, geckoPrices } from "./onchainFlow";
import { ensureWhaleWatcher, whaleSnapshot } from "./whales";

/**
 * Radar wallet besar: menemukan sendiri wallet berdana sangat besar di satu chain, lalu menelusuri
 * pergerakannya otomatis. Sumber penemuan (semua publik, tanpa kunci):
 * 1) daftar wallet dengan saldo koin native terbesar (Blockscout /addresses),
 * 2) pemegang terbesar USDT dan USDC di chain itu (Blockscout /tokens/{alamat}/holders),
 * 3) transfer besar yang baru terdeteksi watcher project (jika sudah hangat).
 * Bursa, DEX, bridge, kontrak, dan alamat burn disaring; yang tersisa adalah wallet orang/lembaga.
 */

const STABLES: Record<string, { sym: string; addr: string }[]> = {
  ethereum: [
    { sym: "USDT", addr: "0xdac17f958d2ee523a2206206994597c13d831ec7" },
    { sym: "USDC", addr: "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48" },
  ],
  base: [{ sym: "USDC", addr: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913" }],
  arbitrum: [
    { sym: "USDC", addr: "0xaf88d065e77c8cc2239327c5edb3a432268e5831" },
    { sym: "USDT", addr: "0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9" },
  ],
  optimism: [
    { sym: "USDC", addr: "0x0b2c639c533813f4aa9d7837caf62653d097ff85" },
    { sym: "USDT", addr: "0x94b008aa00579c1307b0ef2c499ad98a8ce58e58" },
  ],
  polygon: [
    { sym: "USDC", addr: "0x3c499c542cef5e3811e1192ce70d8cc03d5c3359" },
    { sym: "USDT", addr: "0xc2132d05d31c914a87c6611c10748aeb04b58e8f" },
  ],
};
const WATCHER_VENUE: Record<string, string> = { Ethereum: "ethereum", "BNB Chain": "bsc", Arbitrum: "arbitrum", Base: "base" };

const SCAN = 12; // wallet dari daftar saldo/holder yang ditelusuri
const FROM_SIGNALS = 4; // tambahan dari transfer besar yang terdeteksi watcher
const SKIP: EntityKind[] = ["cex", "dex", "bridge", "burn", "contract", "issuer", "others"];

export interface RadarAnalysis {
  conclusion: string;
  risk: "Low" | "Medium" | "High";
  totalIn: number;
  totalOut: number;
  net: number;
  cexShare: number;
  dexShare: number;
  bridgeShare: number;
  pattern: string;
  topDest: { name: string; pct: number; kind: EntityKind } | null;
  txCount: number;
  lastT: number | null;
  /** riwayat dipangkas (wallet sangat aktif) */
  truncated: boolean;
}
export interface RadarItem {
  id: string;
  chain: string;
  chainName: string;
  address: string;
  label: string | null;
  kind: EntityKind;
  balanceUsd: number | null;
  holdings: { symbol: string; usd: number }[];
  signal: { text: string; usd: number; t: number } | null;
}
export interface RadarAnalysisResult {
  analysis: RadarAnalysis;
  active: boolean;
}
export interface RadarData {
  chain: string;
  chainName: string;
  items: RadarItem[];
  universe: number;
  at: number;
  notes: string[];
}

interface Page<T> {
  items: T[];
  next_page_params: Record<string, string | number> | null;
  exchange_rate?: string | null;
}
interface BsRich extends BsAddr {
  coin_balance: string | null;
}
interface BsHolder {
  address: BsAddr;
  value: string;
}

async function listPages<T>(host: string, path: string, pages: number): Promise<{ items: T[]; rate: number | null }> {
  const items: T[] = [];
  let q = "";
  let rate: number | null = null;
  for (let i = 0; i < pages; i++) {
    const page = await scout<Page<T>>(host, `${path}${q ? (path.includes("?") ? "&" : "?") + q : ""}`);
    items.push(...page.items);
    if (i === 0 && page.exchange_rate) rate = Number(page.exchange_rate);
    if (!page.next_page_params) break;
    q = new URLSearchParams(Object.entries(page.next_page_params).map(([k, v]) => [k, String(v)])).toString();
  }
  return { items, rate: rate != null && Number.isFinite(rate) ? rate : null };
}

interface Cand {
  address: string;
  label: string | null;
  kind: EntityKind;
  holdings: Map<string, number>;
  signal: { text: string; usd: number; t: number } | null;
}

export async function radar(chainId: string): Promise<RadarData> {
  const chain = FLOW_CHAINS.find((c) => c.id === chainId);
  if (!chain) throw new Error("chain tidak didukung");
  const notes: string[] = [];
  const cands = new Map<string, Cand>();
  let universe = 0;

  const add = (a: BsAddr | null, symbol: string, usd: number) => {
    if (!a || !isEvmAddress(a.hash) || !(usd > 0)) return;
    const addr = a.hash.toLowerCase();
    universe++;
    if (a.is_contract) return;
    const e = entityOf(addr, a);
    if (SKIP.includes(e.kind) || labelOf(addr)?.kind === "cex") return;
    const c = cands.get(addr) ?? { address: addr, label: e.label, kind: e.kind, holdings: new Map(), signal: null };
    c.holdings.set(symbol, (c.holdings.get(symbol) ?? 0) + usd);
    cands.set(addr, c);
  };

  // 1+2: wallet terkaya & pemegang stablecoin terbesar (hanya chain yang punya Blockscout)
  if (chain.host) {
    const host = chain.host;
    const px = await geckoPrices();
    const jobs: Promise<void>[] = [
      listPages<BsRich>(host, "/addresses", 2).then(({ items, rate }) => {
        const r = rate ?? px[chain.gecko] ?? null;
        if (r == null) return void notes.push(`Harga ${chain.native} tidak tersedia, daftar saldo native dilewati.`);
        for (const it of items) add(it, chain.native, units(it.coin_balance, 18) * r);
      }),
      ...(STABLES[chain.id] ?? []).map((t) =>
        listPages<BsHolder>(host, `/tokens/${t.addr}/holders`, 2).then(({ items }) => {
          for (const it of items) add(it.address, t.sym, units(it.value, 6));
        }),
      ),
    ];
    const res = await Promise.allSettled(jobs);
    const failedJobs = res.filter((r) => r.status === "rejected").length;
    if (failedJobs === res.length) throw (res[0] as PromiseRejectedResult).reason;
    if (failedJobs) notes.push(`${failedJobs} sumber daftar wallet gagal dimuat; hasil bisa kurang lengkap.`);
  } else {
    notes.push("BNB Chain tidak punya daftar wallet terkaya gratis. Radar BNB hanya memakai transfer besar yang terdeteksi watcher.");
  }

  const ranked = [...cands.values()]
    .map((c) => ({ c, usd: [...c.holdings.values()].reduce((s, x) => s + x, 0) }))
    .sort((a, b) => b.usd - a.usd)
    .slice(0, SCAN)
    .map((x) => x.c);

  // 3: transfer besar yang baru terdeteksi watcher project (tambahan, bila sudah hangat)
  try {
    await ensureWhaleWatcher(1_500);
    const events = whaleSnapshot().events.filter((e) => e.kind === "onchain" && WATCHER_VENUE[e.venue] === chain.id && Date.now() - e.t <= 24 * 3_600_000);
    const sig = new Map<string, NonNullable<Cand["signal"]> & { from: boolean }>();
    for (const e of events) {
      if (e.flow === "internal" || e.flow === "mint" || e.flow === "burn") continue;
      const target = e.flow === "cex_out" ? e.to : e.flow === "cex_in" ? e.from : null;
      const both = e.flow === "transfer" ? [e.from, e.to] : [target];
      for (const a of both) {
        if (!a || !isEvmAddress(a) || labelOf(a)) continue;
        const cur = sig.get(a.toLowerCase());
        if (!cur || e.usd > cur.usd) sig.set(a.toLowerCase(), { text: e.title, usd: e.usd, t: e.t, from: a === e.from });
      }
    }
    const extra = [...sig.entries()].sort((a, b) => b[1].usd - a[1].usd).slice(0, FROM_SIGNALS + 6);
    let added = 0;
    for (const [addr, s] of extra) {
      const existing = ranked.find((c) => c.address === addr);
      if (existing) existing.signal = s;
      else if (added < FROM_SIGNALS) {
        ranked.push({ address: addr, label: null, kind: "wallet", holdings: new Map(), signal: s });
        added++;
      }
    }
  } catch {
    notes.push("Watcher transfer besar belum siap; sinyal tambahan dilewati.");
  }

  // urutan: wallet dengan sinyal transfer besar dulu, lalu menurut saldo
  const items: RadarItem[] = ranked
    .map((c) => {
      const holdings = [...c.holdings.entries()].map(([symbol, usd]) => ({ symbol, usd })).sort((x, y) => y.usd - x.usd);
      return {
        id: `${chain.id}:${c.address}`,
        chain: chain.id,
        chainName: chain.name,
        address: c.address,
        label: c.label,
        kind: c.kind,
        balanceUsd: holdings.length ? holdings.reduce((sum, h) => sum + h.usd, 0) : null,
        holdings,
        signal: c.signal,
      } satisfies RadarItem;
    })
    .sort((x, y) => Number(!!y.signal) - Number(!!x.signal) || (y.balanceUsd ?? 0) - (x.balanceUsd ?? 0));
  notes.push("Saldo dihitung dari koin native + USDT/USDC di chain ini (token lain tidak ikut dihitung). Pergerakan = 24 jam terakhir, nilai USD pada harga sekarang.");
  return { chain: chain.id, chainName: chain.name, items, universe, at: Date.now(), notes };
}

/** Tahap 2: telusuri satu wallet (24 jam, 1 hop, mode cepat) dan ringkas jadi analisis kartu. */
export async function analyzeWallet(chainId: string, address: string): Promise<RadarAnalysisResult> {
  const g = await flowReport({ address, chain: chainId, window: "24h", depth: 1, asset: "all", minUsd: 10_000 }, { fast: true });
  const top = g.destinations[0];
  return {
    active: g.edges.length > 0,
    analysis: {
      conclusion: g.conclusion,
      risk: g.risk.level,
      totalIn: g.summary.totalIn,
      totalOut: g.summary.totalOut,
      net: g.summary.net,
      cexShare: g.summary.cexShare,
      dexShare: g.summary.dexShare,
      bridgeShare: g.summary.bridgeShare,
      pattern: g.primaryPattern,
      topDest: top ? { name: top.label ?? `${top.address?.slice(0, 6)}…${top.address?.slice(-4)}`, pct: top.pct, kind: top.kind } : null,
      txCount: g.edges.reduce((sum, e) => sum + e.count, 0),
      lastT: g.summary.lastT,
      truncated: g.coverage.truncated,
    },
  };
}

export const radarCached = (chainId: string) => cached(`flow:radar:${chainId}`, 180_000, () => radar(chainId));
export const analyzeCached = (chainId: string, address: string) => cached(`flow:ana:${chainId}:${address}`, 180_000, () => analyzeWallet(chainId, address));
export const RADAR_CHAINS = SCOUTS.map((c) => c.id as string).concat("bsc");
