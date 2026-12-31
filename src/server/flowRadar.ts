import { isEvmAddress } from "@/lib/assets";
import { labelOf } from "@/lib/labels";
import type { EntityKind, FlowGraph } from "@/lib/onchainFlow";
import { entityOf, FLOW_CHAINS, geckoPrices, getJsonRetry } from "./onchainFlow";
import { tronEntity, tronTopHolders, tronToBase58 } from "./tronFlow";
import { ensureWhaleWatcher, whaleSnapshot } from "./whales";

/**
 * Penemuan wallet besar. Sumber (semua dapat diakses dari server, tanpa Blockscout yang diblokir Cloudflare):
 * 1) pemegang USDT dan USDC terbesar di Ethereum (Ethplorer),
 * 2) transfer besar yang baru terdeteksi watcher project (RPC publik).
 * Disaring: alamat berlabel bursa/DEX/bridge/penerbit/burn, kontrak (eth_getCode), dan alamat yang terlalu
 * "ramai" (nonce tinggi: kemungkinan bursa, bot, atau layanan). Yang tersisa adalah wallet orang/lembaga.
 */

const HOLDER_TOKENS = [
  { sym: "USDT", addr: "0xdac17f958d2ee523a2206206994597c13d831ec7", dec: 6 },
  { sym: "USDC", addr: "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48", dec: 6 },
];
/** Stablecoin utama per chain untuk mencari transfer besar terbaru (alamat kontrak huruf kecil, desimal). */
const CHAIN_STABLES: Record<string, { sym: string; addr: string; dec: number }[]> = {
  bsc: [{ sym: "USDT", addr: "0x55d398326f99059ff775485246999027b3197955", dec: 18 }, { sym: "USDC", addr: "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d", dec: 18 }],
  base: [{ sym: "USDC", addr: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", dec: 6 }],
  arbitrum: [{ sym: "USDC", addr: "0xaf88d065e77c8cc2239327c5edb3a432268e5831", dec: 6 }, { sym: "USDT", addr: "0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9", dec: 6 }],
  optimism: [{ sym: "USDC", addr: "0x0b2c639c533813f4aa9d7837caf62653d097ff85", dec: 6 }, { sym: "USDT", addr: "0x94b008aa00579c1307b0ef2c499ad98a8ce58e58", dec: 6 }],
  polygon: [{ sym: "USDC", addr: "0x3c499c542cef5e3811e1192ce70d8cc03d5c3359", dec: 6 }, { sym: "USDT", addr: "0xc2132d05d31c914a87c6611c10748aeb04b58e8f", dec: 6 }],
};
const BIG_TRANSFER = 300_000; // USD minimum agar sebuah transfer stablecoin dianggap sinyal whale

/** Transfer stablecoin besar terbaru di satu chain (Etherscan v2, per kontrak token). Alamat pengirim dan penerima menjadi kandidat. */
async function recentBigTransfers(chain: (typeof FLOW_CHAINS)[number]): Promise<Map<string, NonNullable<RadarItem["signal"]>>> {
  const key = process.env.ETHERSCAN_API_KEY;
  const out = new Map<string, NonNullable<RadarItem["signal"]>>();
  if (!key) return out;
  for (const t of CHAIN_STABLES[chain.id] ?? []) {
    const body = await getJsonRetry<{ status: string; message: string; result: { hash: string; timeStamp: string; from: string; to: string; value: string }[] | string }>(
      `https://api.etherscan.io/v2/api?chainid=${chain.chainId}&module=account&action=tokentx&contractaddress=${t.addr}&page=1&offset=1000&sort=desc&apikey=${key}`,
    );
    if (!Array.isArray(body.result)) {
      const msg = typeof body.result === "string" ? body.result : body.message;
      if (/no transactions/i.test(msg)) continue;
      throw new Error(`Etherscan ${chain.name}: ${msg}`);
    }
    for (const r of body.result) {
      const usd = Number(r.value) / 10 ** t.dec;
      const at = Number(r.timeStamp) * 1000;
      if (!(usd >= BIG_TRANSFER) || Date.now() - at > 24 * 3_600_000) continue;
      for (const a of [r.from.toLowerCase(), r.to.toLowerCase()]) {
        if (!isEvmAddress(a)) continue;
        const cur = out.get(a);
        if (!cur || usd > cur.usd) out.set(a, { text: `$${usd >= 1e6 ? `${(usd / 1e6).toFixed(2)}M` : `${Math.round(usd / 1e3)}K`} ${t.sym} transfer`, usd, t: at });
      }
    }
  }
  return out;
}

async function discoverTron(): Promise<RadarData> {
  const chain = FLOW_CHAINS.find((c) => c.id === "tron")!;
  const notes: string[] = [];
  const holders = await tronTopHolders(60);
  const items: RadarItem[] = [];
  for (const h of holders) {
    if (items.length >= SCAN + FROM_SIGNALS) break;
    const e = await tronEntity(h.address);
    if (SKIP.includes(e.kind) || e.contract) continue;
    const b58 = tronToBase58(h.address);
    items.push({ id: `tron:${b58}`, chain: "tron", chainName: chain.name, address: b58, label: e.label, kind: e.kind, balanceUsd: h.usd, holdings: [{ symbol: "USDT", usd: h.usd }], signal: null });
  }
  notes.push("Sumber Tron: pemegang USDT-TRC20 terbesar. Bursa, DEX, kontrak, dan penerbit disaring berdasarkan label publik; saldo = USDT. Pergerakan = 24 jam terakhir.");
  return { chain: "tron", chainName: chain.name, items, universe: holders.length, at: Date.now(), notes };
}

const WATCHER_VENUE: Record<string, string> = { Ethereum: "ethereum", "BNB Chain": "bsc", Arbitrum: "arbitrum", Base: "base" };
const SKIP: EntityKind[] = ["cex", "dex", "bridge", "burn", "contract", "issuer", "others"];
const SCAN = 12; // wallet dari daftar pemegang yang masuk radar
const FROM_SIGNALS = 4; // tambahan dari transfer besar watcher
const SHORTLIST = 40; // kandidat teratas yang dicek via RPC
const BUSY_NONCE = 20_000; // di atas ini dianggap bursa/bot/layanan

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
export interface RadarData {
  chain: string;
  chainName: string;
  items: RadarItem[];
  universe: number;
  at: number;
  notes: string[];
}

interface Cand {
  address: string;
  holdings: Map<string, number>;
  signal: RadarItem["signal"];
}

interface EpHolder {
  address: string;
  balance?: number | string;
  rawBalance?: string;
}
async function topHolders(t: (typeof HOLDER_TOKENS)[number]): Promise<{ address: string; usd: number }[]> {
  const key = process.env.ETHPLORER_API_KEY || "freekey";
  const body = await getJsonRetry<{ holders?: EpHolder[]; error?: { message?: string } }>(`https://api.ethplorer.io/getTopTokenHolders/${t.addr}?apiKey=${key}&limit=100`);
  if (body.error) throw new Error(`Ethplorer: ${body.error.message ?? "error"}`);
  return (body.holders ?? []).map((h) => ({ address: h.address.toLowerCase(), usd: Number(h.rawBalance ?? h.balance) / 10 ** t.dec })).filter((h) => isEvmAddress(h.address) && h.usd > 0);
}

/** JSON-RPC batch (satu permintaan HTTP untuk banyak panggilan). */
async function rpcBatch(url: string, calls: { method: string; params: unknown[] }[]): Promise<unknown[]> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(calls.map((c, id) => ({ jsonrpc: "2.0", id, method: c.method, params: c.params }))),
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`${new URL(url).host} menjawab ${res.status}`);
  const arr = (await res.json()) as { id: number; result?: unknown }[];
  const out: unknown[] = new Array(calls.length).fill(undefined);
  for (const r of arr) out[r.id] = r.result;
  return out;
}

const hexNum = (h: unknown) => (typeof h === "string" && /^0x[0-9a-f]+$/i.test(h) ? Number(BigInt(h)) : null);

export async function discover(chainId: string): Promise<RadarData> {
  const chain = FLOW_CHAINS.find((c) => c.id === chainId);
  if (!chain) throw new Error("chain tidak didukung");
  if (chain.kind === "tron") return discoverTron();
  const notes: string[] = [];
  const cands = new Map<string, Cand>();
  let universe = 0;
  const px = await geckoPrices();

  const add = (address: string, symbol: string, usd: number) => {
    const e = entityOf(address);
    if (SKIP.includes(e.kind) || labelOf(address)?.kind === "cex") return;
    const c = cands.get(address) ?? { address, holdings: new Map(), signal: null };
    c.holdings.set(symbol, (c.holdings.get(symbol) ?? 0) + usd);
    cands.set(address, c);
  };

  // 1) pemegang stablecoin terbesar (Ethereum saja)
  if (chain.id === "ethereum") {
    const res = await Promise.allSettled(HOLDER_TOKENS.map(topHolders));
    const bad = res.filter((r) => r.status === "rejected").length;
    if (bad === res.length) throw (res[0] as PromiseRejectedResult).reason;
    if (bad) notes.push(`${bad} daftar pemegang stablecoin gagal dimuat; hasil bisa kurang lengkap.`);
    res.forEach((r, i) => {
      if (r.status !== "fulfilled") return;
      for (const h of r.value) {
        universe++;
        add(h.address, HOLDER_TOKENS[i].sym, h.usd);
      }
    });
  } else notes.push("Daftar pemegang stablecoin hanya tersedia untuk Ethereum; chain ini memakai transfer stablecoin besar terbaru dan pemantau on-chain.");

  // 2) transfer besar yang baru terdeteksi watcher project
  const sig = new Map<string, NonNullable<RadarItem["signal"]>>();
  if (chain.id !== "ethereum") {
    try {
      for (const [a, v] of await recentBigTransfers(chain)) if (!labelOf(a)) sig.set(a, v);
    } catch (e) {
      console.error("[flow-radar]", chain.name, e instanceof Error ? e.message : String(e));
      notes.push(`Transfer besar terbaru ${chain.name} belum bisa dimuat; hasil bisa kurang lengkap.`);
    }
  }
  try {
    await ensureWhaleWatcher(1_500);
    const events = whaleSnapshot().events.filter((e) => e.kind === "onchain" && WATCHER_VENUE[e.venue] === chain.id && Date.now() - e.t <= 24 * 3_600_000);
    for (const e of events) {
      if (e.flow === "internal" || e.flow === "mint" || e.flow === "burn") continue;
      const targets = e.flow === "cex_out" ? [e.to] : e.flow === "cex_in" ? [e.from] : e.flow === "transfer" ? [e.from, e.to] : [];
      for (const a of targets) {
        if (!a || !isEvmAddress(a) || labelOf(a)) continue;
        const k = a.toLowerCase();
        const cur = sig.get(k);
        if (!cur || e.usd > cur.usd) sig.set(k, { text: e.title, usd: e.usd, t: e.t });
      }
    }
  } catch {
    notes.push("Watcher transfer besar belum siap; sinyal tambahan dilewati.");
  }
  const topSignals = [...sig.entries()].sort((a, b) => b[1].usd - a[1].usd).slice(0, FROM_SIGNALS + 4);
  for (const [a, s] of topSignals) {
    const c = cands.get(a) ?? { address: a, holdings: new Map(), signal: null };
    c.signal = s;
    cands.set(a, c);
  }

  // 3) saring lewat RPC: kontrak, alamat terlalu ramai (nonce), sekaligus saldo native
  const total = (c: Cand) => [...c.holdings.values()].reduce((s, x) => s + x, 0);
  const short = [...cands.values()].sort((a, b) => Number(!!b.signal) - Number(!!a.signal) || total(b) - total(a)).slice(0, SHORTLIST + FROM_SIGNALS);
  const kept: Cand[] = [];
  try {
    for (let i = 0; i < short.length; i += 20) {
      const part = short.slice(i, i + 20);
      const r = await rpcBatch(chain.rpc, part.flatMap((c) => [{ method: "eth_getCode", params: [c.address, "latest"] }, { method: "eth_getTransactionCount", params: [c.address, "latest"] }, { method: "eth_getBalance", params: [c.address, "latest"] }]));
      part.forEach((c, j) => {
        const code = r[j * 3];
        const nonce = hexNum(r[j * 3 + 1]);
        const bal = hexNum(r[j * 3 + 2]);
        if (typeof code === "string" && code !== "0x") return; // kontrak
        if (nonce != null && nonce > BUSY_NONCE) return; // bursa/bot/layanan
        if (bal != null && px[chain.gecko]) {
          const eth = (bal / 1e18) * px[chain.gecko];
          if (eth > 1) c.holdings.set(chain.native, eth);
        }
        kept.push(c);
      });
    }
  } catch {
    notes.push("Pengecekan kontrak/aktivitas via RPC gagal; daftar bisa memuat kontrak atau wallet bursa.");
    kept.push(...short);
  }

  const withSignal = kept.filter((c) => c.signal).sort((a, b) => b.signal!.usd - a.signal!.usd).slice(0, FROM_SIGNALS);
  const rest = kept.filter((c) => !withSignal.includes(c)).sort((a, b) => total(b) - total(a)).slice(0, SCAN);
  const items: RadarItem[] = [...withSignal, ...rest].map((c) => {
    const e = entityOf(c.address);
    const holdings = [...c.holdings.entries()].map(([symbol, usd]) => ({ symbol, usd })).sort((x, y) => y.usd - x.usd);
    return { id: `${chain.id}:${c.address}`, chain: chain.id, chainName: chain.name, address: c.address, label: e.label, kind: e.kind, balanceUsd: holdings.length ? holdings.reduce((s, h) => s + h.usd, 0) : null, holdings, signal: c.signal };
  });
  notes.push(chain.id === "ethereum" ? "Sumber: pemegang USDT/USDC terbesar dan transfer besar yang terdeteksi. Bursa, kontrak, dan alamat super-ramai disaring; saldo = USDT/USDC + ETH. Pergerakan = 24 jam terakhir, nilai USD pada harga sekarang." : `Sumber ${chain.name}: transfer stablecoin ≥ $${BIG_TRANSFER / 1000}K dalam 24 jam terakhir dan pemantau on-chain. Bursa, kontrak, dan alamat super-ramai disaring; saldo = native + stablecoin yang terdeteksi. Pergerakan = 24 jam terakhir.`);
  return { chain: chain.id, chainName: chain.name, items, universe, at: Date.now(), notes };
}

/** Ringkas satu graf aliran dana menjadi analisis untuk kartu radar. */
export function summarize(g: FlowGraph): RadarAnalysis {
  const top = g.destinations[0];
  return {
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
  };
}
