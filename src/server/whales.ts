import { persistWhaleEvent } from "./whaleHistory";
import { labelOf } from "@/lib/labels";
import { getJson } from "./cache";
import { rpc } from "./sources";

/**
 * Pengawas whale di memori proses server. Mulai saat /api/whales pertama kali dipanggil,
 * lalu memantau terus (butuh server yang tetap hidup: VM, Cloud Run dengan min-instances 1, dsb.).
 *
 * Sumber (semua gratis, publik):
 * - Hyperliquid: posisi akun-akun terbesar dari leaderboard publik, dibandingkan tiap menit → buka/tambah/tutup/balik posisi.
 * - OKX & Coinbase: trade besar (taker) di pasar utama.
 * - On-chain: transfer USDT/USDC besar di Ethereum, BNB Chain, Arbitrum, Base (eth_getLogs node publik), ETH besar, dan BTC besar di mempool.
 */

export type WhaleKind = "position" | "trade" | "onchain";
export interface WhaleEvent {
  id: string;
  kind: WhaleKind;
  t: number;
  coin: string;
  /** long/short untuk posisi, buy/sell untuk trade, transfer untuk on-chain */
  side: "long" | "short" | "buy" | "sell" | "transfer";
  usd: number;
  price: number | null;
  venue: string;
  title: string;
  detail: string;
  address?: string;
  from?: string | null;
  to?: string | null;
  link?: string;
  /** Hanya posisi perp: aksi terstruktur (bukan ditebak dari judul) */
  action?: "open" | "add" | "reduce" | "close" | "flip";
  /** Hanya on-chain: arah aliran. "internal" = antar-alamat bursa (bukan beli/jual) */
  flow?: "cex_in" | "cex_out" | "internal" | "mint" | "burn" | "transfer";
  cex?: string;
}

export interface WhalePosition {
  address: string;
  accountValue: number;
  coin: string;
  side: "long" | "short";
  size: number;
  usd: number;
  entry: number;
  mark: number | null;
  liq: number | null;
  leverage: number | null;
  pnl: number;
  roe: number | null;
}

const MAX_EVENTS = 600;
const state = {
  started: false,
  events: [] as WhaleEvent[],
  positions: [] as WhalePosition[],
  prevPositions: new Map<string, WhalePosition>(),
  whales: [] as { address: string; accountValue: number }[],
  whalesAt: 0,
  okxSeen: new Map<string, string>(),
  cbSeen: new Map<string, number>(),
  lastBlock: new Map<string, number>(),
  btcSeen: new Set<string>(),
  errors: new Map<string, string>(),
  ticks: 0,
  startedAt: 0,
};

function push(e: WhaleEvent) {
  if (state.events.some((x) => x.id === e.id)) return;
  state.events.unshift(e);
  persistWhaleEvent(e);
  if (state.events.length > MAX_EVENTS) state.events.length = MAX_EVENTS;
}

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const nameOf = (a: string | null | undefined) => (a ? (labelOf(a)?.name ?? short(a)) : "?");
const fmtUsd = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : `$${(n / 1e3).toFixed(0)}K`);

async function hlInfo<T>(body: unknown): Promise<T> {
  const res = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Hyperliquid ${res.status}`);
  return res.json() as Promise<T>;
}

/* ---------- Hyperliquid: posisi whale ---------- */

async function refreshWhaleList() {
  if (Date.now() - state.whalesAt < 6 * 3600_000 && state.whales.length) return;
  const d = await getJson<{ leaderboardRows: { ethAddress: string; accountValue: string }[] }>(
    "https://stats-data.hyperliquid.xyz/Mainnet/leaderboard",
  );
  state.whales = d.leaderboardRows
    .map((r) => ({ address: r.ethAddress, accountValue: Number(r.accountValue) }))
    .filter((r) => r.accountValue > 1e6)
    .sort((a, b) => b.accountValue - a.accountValue)
    .slice(0, 80);
  state.whalesAt = Date.now();
}

interface ClearingState {
  marginSummary: { accountValue: string };
  assetPositions: {
    position: {
      coin: string;
      szi: string;
      entryPx: string;
      positionValue: string;
      unrealizedPnl: string;
      returnOnEquity: string;
      liquidationPx: string | null;
      leverage: { value: number };
    };
  }[];
}

async function pollPositions(marks: Map<string, number>) {
  await refreshWhaleList();
  const all: WhalePosition[] = [];
  const queue = [...state.whales];
  const worker = async () => {
    for (let w = queue.shift(); w; w = queue.shift()) {
      try {
        const cs = await hlInfo<ClearingState>({ type: "clearinghouseState", user: w.address });
        for (const { position: p } of cs.assetPositions) {
          const size = Number(p.szi);
          if (!size) continue;
          all.push({
            address: w.address,
            accountValue: Number(cs.marginSummary.accountValue),
            coin: p.coin,
            side: size > 0 ? "long" : "short",
            size: Math.abs(size),
            usd: Number(p.positionValue),
            entry: Number(p.entryPx),
            mark: marks.get(p.coin) ?? null,
            liq: p.liquidationPx ? Number(p.liquidationPx) : null,
            leverage: p.leverage?.value ?? null,
            pnl: Number(p.unrealizedPnl),
            roe: Number(p.returnOnEquity) * 100,
          });
        }
      } catch {
        // Lewati akun ini pada putaran ini.
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  if (!all.length) return;

  const now = Date.now();
  const next = new Map(all.map((p) => [`${p.address}:${p.coin}`, p]));
  const first = state.prevPositions.size === 0;
  if (!first) {
    for (const [key, p] of next) {
      const prev = state.prevPositions.get(key);
      const who = short(p.address);
      if (!prev) {
        if (p.usd >= 1e6)
          push({
            id: `hl:open:${key}:${Math.round(p.size)}`,
            action: "open",
            kind: "position",
            t: now,
            coin: p.coin,
            side: p.side,
            usd: p.usd,
            price: p.entry,
            venue: "Hyperliquid",
            title: `Whale buka ${p.side.toUpperCase()} ${p.coin} ${fmtUsd(p.usd)}`,
            detail: `${who} · ${p.leverage ?? "?"}x · entry $${p.entry} · likuidasi ${p.liq ? `$${p.liq}` : "–"}`,
            address: p.address,
            link: `https://app.hyperliquid.xyz/explorer/address/${p.address}`,
          });
      } else if (prev.side !== p.side && Math.max(p.usd, prev.usd) >= 1e6) {
        push({
          id: `hl:flip:${key}:${now}`,
          action: "flip",
          kind: "position",
          t: now,
          coin: p.coin,
          side: p.side,
          usd: p.usd,
          price: p.entry,
          venue: "Hyperliquid",
          title: `Whale BALIK ke ${p.side.toUpperCase()} ${p.coin} ${fmtUsd(p.usd)}`,
          detail: `${who} · sebelumnya ${prev.side} ${fmtUsd(prev.usd)}`,
          address: p.address,
          link: `https://app.hyperliquid.xyz/explorer/address/${p.address}`,
        });
      } else {
        const addUsd = (p.size - prev.size) * (p.mark ?? p.entry);
        if (Math.abs(addUsd) >= 1e6)
          push({
            id: `hl:chg:${key}:${Math.round(p.size)}`,
            action: addUsd > 0 ? "add" : "reduce",
            kind: "position",
            t: now,
            coin: p.coin,
            side: p.side,
            usd: Math.abs(addUsd),
            price: p.mark,
            venue: "Hyperliquid",
            title: `Whale ${addUsd > 0 ? "TAMBAH" : "KURANGI"} ${p.side.toUpperCase()} ${p.coin} ${fmtUsd(Math.abs(addUsd))}`,
            detail: `${who} · total sekarang ${fmtUsd(p.usd)} · ${p.leverage ?? "?"}x · PnL ${fmtUsd(Math.abs(p.pnl))}${p.pnl < 0 ? " rugi" : " untung"}`,
            address: p.address,
            link: `https://app.hyperliquid.xyz/explorer/address/${p.address}`,
          });
      }
    }
    for (const [key, prev] of state.prevPositions) {
      if (!next.has(key) && prev.usd >= 1e6)
        push({
          id: `hl:close:${key}:${now}`,
          action: "close",
          kind: "position",
          t: now,
          coin: prev.coin,
          side: prev.side,
          usd: prev.usd,
          price: prev.mark,
          venue: "Hyperliquid",
          title: `Whale TUTUP ${prev.side.toUpperCase()} ${prev.coin} ${fmtUsd(prev.usd)}`,
          detail: `${short(prev.address)} · PnL terakhir ${prev.pnl >= 0 ? "+" : "−"}${fmtUsd(Math.abs(prev.pnl))}`,
          address: prev.address,
          link: `https://app.hyperliquid.xyz/explorer/address/${prev.address}`,
        });
    }
  }
  state.prevPositions = next;
  state.positions = all.sort((a, b) => b.usd - a.usd);
}

/* ---------- Trade besar di bursa ---------- */

const OKX_COINS = ["BTC", "ETH", "SOL", "XRP", "DOGE", "SUI", "PEPE", "HYPE"];
const TRADE_MIN: Record<string, number> = { BTC: 1_000_000, ETH: 750_000 };
const DEFAULT_TRADE_MIN = 300_000;

async function pollOkx(ctVal: Map<string, number>) {
  await Promise.all(
    OKX_COINS.map(async (c) => {
      const inst = `${c}-USDT-SWAP`;
      const d = await getJson<{ data: { tradeId: string; px: string; sz: string; side: string; ts: string }[] }>(
        `https://www.okx.com/api/v5/market/trades?instId=${inst}&limit=500`,
      );
      const seen = state.okxSeen.get(c);
      const cv = ctVal.get(inst) ?? 1;
      // Gabungkan eksekusi beruntun di milidetik & sisi yang sama: satu order besar sering terisi banyak potongan.
      const groups = new Map<string, { usd: number; px: number; side: string; ts: number; id: string }>();
      for (const t of d.data) {
        if (seen && BigInt(t.tradeId) <= BigInt(seen)) continue;
        const key = `${t.ts}:${t.side}`;
        const usd = Number(t.sz) * cv * Number(t.px);
        const g = groups.get(key) ?? { usd: 0, px: Number(t.px), side: t.side, ts: Number(t.ts), id: t.tradeId };
        g.usd += usd;
        groups.set(key, g);
      }
      if (d.data[0]) state.okxSeen.set(c, d.data[0].tradeId);
      if (!seen) return; // Putaran pertama hanya menandai posisi baca.
      for (const g of groups.values()) {
        if (g.usd < (TRADE_MIN[c] ?? DEFAULT_TRADE_MIN)) continue;
        push({
          id: `okx:${c}:${g.id}`,
          kind: "trade",
          t: g.ts,
          coin: c,
          side: g.side === "buy" ? "buy" : "sell",
          usd: g.usd,
          price: g.px,
          venue: "OKX perp",
          title: `${g.side === "buy" ? "MARKET BUY" : "MARKET SELL"} besar ${c} ${fmtUsd(g.usd)}`,
          detail: `OKX ${inst} @ $${g.px}`,
        });
      }
    }),
  );
}

async function pollCoinbase() {
  await Promise.all(
    ["BTC", "ETH", "SOL"].map(async (c) => {
      const rows = await getJson<{ trade_id: number; price: string; size: string; side: string; time: string }[]>(
        `https://api.exchange.coinbase.com/products/${c}-USD/trades?limit=1000`,
      );
      const seen = state.cbSeen.get(c);
      if (rows[0]) state.cbSeen.set(c, rows[0].trade_id);
      if (!seen) return;
      const groups = new Map<string, { usd: number; px: number; side: string; ts: number; id: number }>();
      for (const r of rows) {
        if (r.trade_id <= seen) continue;
        // Di Coinbase, `side` adalah sisi maker; taker = kebalikannya.
        const taker = r.side === "sell" ? "buy" : "sell";
        const key = `${r.time.slice(0, 22)}:${taker}`;
        const g = groups.get(key) ?? { usd: 0, px: Number(r.price), side: taker, ts: Date.parse(r.time), id: r.trade_id };
        g.usd += Number(r.size) * Number(r.price);
        groups.set(key, g);
      }
      for (const g of groups.values()) {
        if (g.usd < (TRADE_MIN[c] ?? DEFAULT_TRADE_MIN) / 2) continue;
        push({
          id: `cb:${c}:${g.id}`,
          kind: "trade",
          t: g.ts,
          coin: c,
          side: g.side === "buy" ? "buy" : "sell",
          usd: g.usd,
          price: g.px,
          venue: "Coinbase spot",
          title: `${g.side === "buy" ? "BELI" : "JUAL"} spot besar ${c} ${fmtUsd(g.usd)}`,
          detail: `Coinbase ${c}-USD @ $${g.px} · pembeli AS / institusi`,
        });
      }
    }),
  );
}

/* ---------- On-chain ---------- */

const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const CHAINS = [
  {
    id: "eth",
    name: "Ethereum",
    rpc: "https://ethereum-rpc.publicnode.com",
    explorer: "https://etherscan.io/tx/",
    window: 40,
    tokens: [
      { sym: "USDT", addr: "0xdac17f958d2ee523a2206206994597c13d831ec7", dec: 6 },
      { sym: "USDC", addr: "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48", dec: 6 },
    ],
    native: "ETH",
  },
  {
    id: "bsc",
    name: "BNB Chain",
    rpc: "https://bsc-rpc.publicnode.com",
    explorer: "https://bscscan.com/tx/",
    window: 150,
    tokens: [
      { sym: "USDT", addr: "0x55d398326f99059ff775485246999027b3197955", dec: 18 },
      { sym: "USDC", addr: "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d", dec: 18 },
    ],
    native: null,
  },
  {
    id: "arb",
    name: "Arbitrum",
    rpc: "https://arbitrum-one-rpc.publicnode.com",
    explorer: "https://arbiscan.io/tx/",
    window: 400,
    tokens: [
      { sym: "USDC", addr: "0xaf88d065e77c8cc2239327c5edb3a432268e5831", dec: 6 },
      { sym: "USDT", addr: "0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9", dec: 6 },
    ],
    native: null,
  },
  {
    id: "base",
    name: "Base",
    rpc: "https://base-rpc.publicnode.com",
    explorer: "https://basescan.org/tx/",
    window: 200,
    tokens: [{ sym: "USDC", addr: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", dec: 6 }],
    native: null,
  },
];
const ONCHAIN_MIN = 2_000_000;

const topicAddr = (t: string) => `0x${t.slice(26)}`;

async function pollChain(chain: (typeof CHAINS)[number], ethPrice: number | null) {
  const head = Number(BigInt(await rpc<string>(chain.rpc, "eth_blockNumber")));
  const last = state.lastBlock.get(chain.id);
  const from = last ? last + 1 : head - chain.window;
  if (from > head) return;
  const fromBlock = `0x${Math.max(from, head - chain.window).toString(16)}`;
  const logs = await rpc<{ address: string; topics: string[]; data: string; transactionHash: string; logIndex: string }[]>(chain.rpc, "eth_getLogs", [
    { fromBlock, toBlock: `0x${head.toString(16)}`, address: chain.tokens.map((t) => t.addr), topics: [TRANSFER] },
  ]);
  state.lastBlock.set(chain.id, head);
  const firstRun = !last;
  for (const l of logs) {
    const token = chain.tokens.find((t) => t.addr === l.address.toLowerCase());
    if (!token || l.topics.length < 3) continue;
    const amount = Number(BigInt(l.data) / 10n ** BigInt(Math.max(token.dec - 2, 0))) / 100;
    if (amount < ONCHAIN_MIN) continue;
    const from = topicAddr(l.topics[1]);
    const to = topicAddr(l.topics[2]);
    const lf = labelOf(from);
    const lt = labelOf(to);
    const internal = lf?.kind === "cex" && lt?.kind === "cex";
    const flow: WhaleEvent["flow"] = lf?.kind === "burn" ? "mint" : lt?.kind === "burn" ? "burn" : internal ? "internal" : lt?.kind === "cex" ? "cex_in" : lf?.kind === "cex" ? "cex_out" : "transfer";
    const verb =
      lf?.kind === "burn" ? "DICETAK" : lt?.kind === "burn" ? "DIBAKAR" : internal ? "antar-alamat bursa (internal)" : lt?.kind === "cex" ? "MASUK BURSA" : lf?.kind === "cex" ? "KELUAR BURSA" : "transfer";
    push({
      id: `oc:${chain.id}:${l.transactionHash}:${l.logIndex}`,
      kind: "onchain",
      t: Date.now() - (firstRun ? 60_000 : 0),
      coin: token.sym,
      side: "transfer",
      usd: amount,
      price: 1,
      venue: chain.name,
      title: `${fmtUsd(amount)} ${token.sym} ${verb}`,
      detail: `${nameOf(from)} → ${nameOf(to)} · ${chain.name}`,
      from,
      to,
      flow,
      cex: flow === "cex_in" ? lt?.name : flow === "cex_out" ? lf?.name : undefined,
      link: chain.explorer + l.transactionHash,
    });
  }
  // ETH besar langsung dari blok terbaru (hanya Ethereum, 2 blok per putaran).
  if (chain.native && ethPrice) {
    for (let b = head; b > head - 2; b--) {
      const block = await rpc<{ transactions: { hash: string; from: string; to: string | null; value: string }[]; timestamp: string }>(chain.rpc, "eth_getBlockByNumber", [
        `0x${b.toString(16)}`,
        true,
      ]);
      for (const tx of block.transactions) {
        const eth = Number(BigInt(tx.value) / 10n ** 15n) / 1000;
        const usd = eth * ethPrice;
        if (usd < ONCHAIN_MIN) continue;
        const lt = labelOf(tx.to);
        const lf = labelOf(tx.from);
        const ethInternal = lf?.kind === "cex" && lt?.kind === "cex";
        const ethFlow: WhaleEvent["flow"] = ethInternal ? "internal" : lt?.kind === "cex" ? "cex_in" : lf?.kind === "cex" ? "cex_out" : "transfer";
        push({
          id: `oc:eth:${tx.hash}`,
          flow: ethFlow,
          cex: ethFlow === "cex_in" ? lt?.name : ethFlow === "cex_out" ? lf?.name : undefined,
          kind: "onchain",
          t: Number(BigInt(block.timestamp)) * 1000,
          coin: "ETH",
          side: "transfer",
          usd,
          price: ethPrice,
          venue: "Ethereum",
          title: `${eth.toLocaleString("en-US", { maximumFractionDigits: 0 })} ETH (${fmtUsd(usd)}) ${lt?.kind === "cex" ? "MASUK BURSA" : lf?.kind === "cex" ? "KELUAR BURSA" : "transfer"}`,
          detail: `${nameOf(tx.from)} → ${nameOf(tx.to)}`,
          from: tx.from,
          to: tx.to,
          link: `https://etherscan.io/tx/${tx.hash}`,
        });
      }
    }
  }
}

async function pollBtc(btcPrice: number | null) {
  if (!btcPrice) return;
  const d = await getJson<{ txs: { hash: string; time: number; out: { value: number }[] }[] }>("https://blockchain.info/unconfirmed-transactions?format=json");
  for (const tx of d.txs) {
    if (state.btcSeen.has(tx.hash)) continue;
    state.btcSeen.add(tx.hash);
    const btc = tx.out.reduce((a, o) => a + o.value, 0) / 1e8;
    const usd = btc * btcPrice;
    if (usd < ONCHAIN_MIN) continue;
    push({
      id: `oc:btc:${tx.hash}`,
      kind: "onchain",
      t: tx.time * 1000,
      coin: "BTC",
      side: "transfer",
      usd,
      price: btcPrice,
      venue: "Bitcoin",
      title: `${btc.toLocaleString("en-US", { maximumFractionDigits: 1 })} BTC (${fmtUsd(usd)}) dipindahkan`,
      detail: "Transaksi besar di mempool (belum terkonfirmasi)",
      link: `https://mempool.space/tx/${tx.hash}`,
    });
  }
  if (state.btcSeen.size > 5000) state.btcSeen = new Set([...state.btcSeen].slice(-2000));
}

/* ---------- Loop ---------- */

async function safe(name: string, f: () => Promise<unknown>) {
  try {
    await f();
    state.errors.delete(name);
  } catch (e) {
    state.errors.set(name, e instanceof Error ? e.message : String(e));
  }
}

async function tick() {
  state.ticks++;
  let marks = new Map<string, number>();
  let ctVal = new Map<string, number>();
  await safe("harga", async () => {
    const res = await hlInfo<[{ universe: { name: string }[] }, { markPx: string }[]]>({ type: "metaAndAssetCtxs" });
    marks = new Map(res[0].universe.map((u, i) => [u.name, Number(res[1][i]?.markPx)]));
  });
  await safe("okx-inst", async () => {
    const d = await getJson<{ data: { instId: string; ctVal: string }[] }>("https://www.okx.com/api/v5/public/instruments?instType=SWAP");
    ctVal = new Map(d.data.map((i) => [i.instId, Number(i.ctVal)]));
  });
  const tasks: Promise<unknown>[] = [safe("OKX", () => pollOkx(ctVal)), safe("Coinbase", pollCoinbase)];
  // Posisi & on-chain lebih berat: tiap 4 putaran (±1 menit).
  if (state.ticks % 4 === 1) {
    tasks.push(safe("Hyperliquid", () => pollPositions(marks)));
    for (const c of CHAINS) tasks.push(safe(c.name, () => pollChain(c, marks.get("ETH") ?? null)));
    tasks.push(safe("Bitcoin", () => pollBtc(marks.get("BTC") ?? null)));
  }
  await Promise.all(tasks);
}

let lastTick = 0;
let running: Promise<void> | null = null;

function runTick(): Promise<void> {
  running ??= tick()
    .catch(() => {})
    .finally(() => {
      lastTick = Date.now();
      running = null;
    });
  return running;
}

/**
 * Server biasa (VM/Docker): loop tiap 15 detik di latar belakang.
 * Serverless (Vercel): loop bisa dibekukan di antara permintaan, jadi permintaan yang datang saat data
 * lebih tua dari 30 detik ikut menjalankan satu putaran (dibatasi `waitMs`).
 */
export async function ensureWhaleWatcher(waitMs = 20_000) {
  if (!state.started) {
    state.started = true;
    state.startedAt = Date.now();
    const loop = async () => {
      await runTick();
      setTimeout(loop, 15_000);
    };
    void loop();
  }
  if (Date.now() - lastTick > 30_000) {
    await Promise.race([runTick(), new Promise((r) => setTimeout(r, waitMs))]);
  }
}

export function whaleSnapshot() {
  return {
    events: state.events,
    positions: state.positions.slice(0, 200),
    whales: state.whales.length,
    errors: Object.fromEntries(state.errors),
    warming: state.ticks < 1 || (state.events.length === 0 && state.ticks < 3),
    startedAt: state.startedAt,
    ticks: state.ticks,
  };
}
