import { labelOf } from "@/lib/labels";
import { buildFlow, WINDOWS, type Entity, type EntityKind, type FlowGraph, type FlowParams, type Transfer } from "@/lib/onchainFlow";
import { units } from "./blockscout";
import { cached, getJson } from "./cache";
import { GECKO, geckoHeaders, rpc } from "./sources";
import { tronEntity, tronRaw, tronToBase58, tronToHex } from "./tronFlow";

/**
 * Data transaksi asli untuk On-Chain Flow.
 * - Ethereum, Base, Arbitrum, Optimism, Polygon: Blockscout (gratis, tanpa kunci), mencakup tx native, transfer ERC-20, dan internal tx.
 * - BNB Chain: Etherscan API v2 (chainid 56), butuh ETHERSCAN_API_KEY.
 * Harga USD: kurs dari Blockscout (token) dan CoinGecko (koin native), yaitu harga saat ini, bukan saat transaksi.
 */

export class FlowError extends Error {
  constructor(
    message: string,
    public status = 502,
  ) {
    super(message);
  }
}

export interface FlowChain {
  id: string;
  name: string;
  native: string;
  explorer: string;
  /** id CoinGecko untuk koin native */
  gecko: string;
  /** id platform CoinGecko untuk harga token berdasarkan alamat kontrak */
  platform: string;
  chainId: number;
  rpc: string;
  /** "tron" memakai TronGrid/Tronscan, bukan Etherscan v2 */
  kind?: "evm" | "tron";
}

/** Semua chain memakai Etherscan API v2 (satu kunci). Paket gratis Etherscan hanya mencakup sebagian chain. */
export const FLOW_CHAINS: FlowChain[] = [
  { id: "ethereum", name: "Ethereum", native: "ETH", explorer: "https://etherscan.io", gecko: "ethereum", platform: "ethereum", chainId: 1, rpc: "https://ethereum-rpc.publicnode.com" },
  { id: "base", name: "Base", native: "ETH", explorer: "https://basescan.org", gecko: "ethereum", platform: "base", chainId: 8453, rpc: "https://base-rpc.publicnode.com" },
  { id: "arbitrum", name: "Arbitrum", native: "ETH", explorer: "https://arbiscan.io", gecko: "ethereum", platform: "arbitrum-one", chainId: 42161, rpc: "https://arbitrum-one-rpc.publicnode.com" },
  { id: "optimism", name: "Optimism", native: "ETH", explorer: "https://optimistic.etherscan.io", gecko: "ethereum", platform: "optimistic-ethereum", chainId: 10, rpc: "https://optimism-rpc.publicnode.com" },
  { id: "polygon", name: "Polygon", native: "POL", explorer: "https://polygonscan.com", gecko: "polygon-ecosystem-token", platform: "polygon-pos", chainId: 137, rpc: "https://polygon-bor-rpc.publicnode.com" },
  { id: "bsc", name: "BNB Chain", native: "BNB", explorer: "https://bscscan.com", gecko: "binancecoin", platform: "binance-smart-chain", chainId: 56, rpc: "https://bsc-rpc.publicnode.com" },
  { id: "tron", name: "Tron", native: "TRX", explorer: "https://tronscan.org/#", gecko: "tron", platform: "tron", chainId: 0, rpc: "", kind: "tron" },
];

/* ---------------------------------------------------------------- label */

/** Label bawaan untuk alamat publik yang dikenal luas (selain daftar di src/lib/labels.ts). */
const KNOWN: Record<string, { name: string; kind: EntityKind }> = {
  "0x7a250d5630b4cf539739df2c5dacb4c659f2488d": { name: "Uniswap V2 Router", kind: "dex" },
  "0xe592427a0aece92de3edee1f18e0157c05861564": { name: "Uniswap V3 Router", kind: "dex" },
  "0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45": { name: "Uniswap V3 Router 2", kind: "dex" },
  "0x1111111254eeb25477b68fb85ed929f73a960582": { name: "1inch V5 Router", kind: "dex" },
  "0x111111125421ca6dc452d289314280a0f8842a65": { name: "1inch V6 Router", kind: "dex" },
  "0xdef1c0ded9bec7f1a1670819833240f027b25eff": { name: "0x Exchange Proxy", kind: "dex" },
  "0x3f5ce5fbfe3e9af3971dd833d26ba9b5c936f0be": { name: "Binance (hot wallet)", kind: "cex" },
  "0xd551234ae421e3bcba99a0da6d736074f22192ff": { name: "Binance (hot wallet)", kind: "cex" },
  "0x564286362092d8e7936f0549571a803b203aaced": { name: "Binance (hot wallet)", kind: "cex" },
  "0x0681d8db095565fe8a346fa0277bffde9c0edbbf": { name: "Binance (hot wallet)", kind: "cex" },
  "0xfe9e8709d3215310075d67e3ed32a380ccf451c8": { name: "Binance (hot wallet)", kind: "cex" },
  "0x4e9ce36e442e55ecd9025b9a6e0d88485d628a67": { name: "Binance (hot wallet)", kind: "cex" },
  "0x99c9fc46f92e8a1c0dec1b1747d010903e884be1": { name: "Optimism Bridge", kind: "bridge" },
  "0x3154cf16ccdb4c6d922629664174b904d80f2c35": { name: "Base Bridge", kind: "bridge" },
  "0x4dbd4fc535ac27206064b68ffcf827b0a60bab3f": { name: "Arbitrum Bridge", kind: "bridge" },
  "0xa0c68c638235ee32657e8f720a23cec1bfc77c77": { name: "Polygon Bridge", kind: "bridge" },
  "0x40ec5b33f54e0e8a33a975908c5ba1c14e5bbbdf": { name: "Polygon Bridge", kind: "bridge" },
  "0x3ee18b2214aff97000d974cf647e7c347e8fa585": { name: "Wormhole Bridge", kind: "bridge" },
  "0x000000000000000000000000000000000000dead": { name: "Burn (dead)", kind: "burn" },
};

export function entityOf(address: string): Entity {
  const lower = address.toLowerCase();
  const known = labelOf(lower);
  if (known) return { label: known.name, kind: known.kind, contract: false };
  const kn = KNOWN[lower];
  if (kn) return { label: kn.name, kind: kn.kind, contract: kn.kind !== "cex" };
  return { label: null, kind: "wallet", contract: false };
}

function mergeEntity(map: Map<string, Entity>, address: string, next: Entity) {
  const cur = map.get(address);
  if (!cur) return void map.set(address, next);
  const useNext = !cur.label && !!next.label;
  map.set(address, { label: cur.label ?? next.label, kind: useNext ? next.kind : cur.kind === "wallet" && next.kind !== "wallet" ? next.kind : cur.kind, contract: cur.contract || next.contract });
}

/* ---------------------------------------------------------------- HTTP dengan retry */

/** GET JSON dengan 2x ulang cepat bila server menjawab 5xx/429 atau koneksi gagal (4xx lain tidak diulang). */
export async function getJsonRetry<T>(url: string, init: RequestInit = {}): Promise<T> {
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await getJson<T>(url, init);
    } catch (error) {
      last = error;
      const status = /menjawab (\d{3})/.exec(error instanceof Error ? error.message : "")?.[1];
      if (status && Number(status) < 500 && status !== "429") throw error;
      if (attempt < 2) await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
  throw last;
}

/* ---------------------------------------------------------------- harga */

const GECKO_IDS = "ethereum,polygon-ecosystem-token,binancecoin,bitcoin,tron";
export async function geckoPrices(): Promise<Record<string, number>> {
  try {
    const { value } = await cached("flow:px", 120_000, () => getJsonRetry<Record<string, { usd?: number }>>(`${GECKO}/simple/price?ids=${GECKO_IDS}&vs_currencies=usd`, { headers: geckoHeaders() }));
    return Object.fromEntries(Object.entries(value).flatMap(([k, v]) => (typeof v.usd === "number" ? [[k, v.usd]] : [])));
  } catch {
    return {};
  }
}

/** Stablecoin yang harganya dipatok $1 (alamat kontrak, huruf kecil). Selebihnya dicari lewat CoinGecko. */
const STABLE_USD = new Set([
  "0xdac17f958d2ee523a2206206994597c13d831ec7", // USDT
  "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48", // USDC
  "0x6b175474e89094c44da98b954eedeac495271d0f", // DAI
  "0xc5f0f7b66764f6ec8c8dff7ba683102295e16409", // FDUSD
  "0x6c3ea9036406852006290770bedfcaba0e23a0e8", // PYUSD
  "0x0000000000085d4780b73119b644ae5ecd22b376", // TUSD
  "0xdc035d45d973e3ec169d2276ddab16f1e407384f", // USDS
  "0x4c9edd5852cd905f086c759e8383e09bff1e68b3", // USDe
  "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", // USDC Base
  "0xaf88d065e77c8cc2239327c5edb3a432268e5831", // USDC Arbitrum
  "0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9", // USDT Arbitrum
  "0x0b2c639c533813f4aa9d7837caf62653d097ff85", // USDC Optimism
  "0x94b008aa00579c1307b0ef2c499ad98a8ce58e58", // USDT Optimism
  "0x3c499c542cef5e3811e1192ce70d8cc03d5c3359", // USDC Polygon
  "0xc2132d05d31c914a87c6611c10748aeb04b58e8f", // USDT Polygon
  "0x55d398326f99059ff775485246999027b3197955", // USDT BNB
  "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d", // USDC BNB
  "0xe9e7cea3dedca5984780bafc599bd69add087d56", // BUSD BNB
]);
/** Token bungkus yang harganya mengikuti koin dasarnya. */
const WRAPPED: Record<string, string> = {
  "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2": "ethereum", // WETH
  "0x2260fac5e5542a773aa44fbcfedf7c193bc2c599": "bitcoin", // WBTC
  "0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c": "binancecoin", // WBNB
  "0x7130d2a12b9bcbfae4f2634d864a1ee1ce3ead9c": "bitcoin", // BTCB
  "0x2170ed0880ac9a755fd29b2688956bd959f933f8": "ethereum", // ETH di BNB Chain
};

const tokenCache = new Map<string, { v: number | null; t: number }>();
/** Harga USD token per alamat kontrak: stablecoin/bungkus dari tabel, sisanya CoinGecko (1 panggilan per 30 token). */
async function tokenPrices(chain: FlowChain, contracts: string[], px: Record<string, number>): Promise<Map<string, number | null>> {
  const out = new Map<string, number | null>();
  const need: string[] = [];
  for (const c of new Set(contracts)) {
    if (STABLE_USD.has(c)) out.set(c, 1);
    else if (WRAPPED[c]) out.set(c, px[WRAPPED[c]] ?? null);
    else {
      const hit = tokenCache.get(`${chain.platform}:${c}`);
      if (hit && Date.now() - hit.t < 600_000) out.set(c, hit.v);
      else need.push(c);
    }
  }
  for (let i = 0; i < need.length; i += 30) {
    const chunk = need.slice(i, i + 30);
    try {
      const body = await getJsonRetry<Record<string, { usd?: number }>>(`${GECKO}/simple/token_price/${chain.platform}?contract_addresses=${chunk.join(",")}&vs_currencies=usd`, { headers: geckoHeaders() });
      for (const c of chunk) {
        const v = typeof body[c]?.usd === "number" ? body[c].usd! : null;
        tokenCache.set(`${chain.platform}:${c}`, { v, t: Date.now() });
        out.set(c, v);
      }
    } catch {
      for (const c of chunk) out.set(c, null); // gagal: anggap tanpa harga (tidak di-cache, dicoba lagi nanti)
    }
  }
  return out;
}

/* ---------------------------------------------------------------- Etherscan v2 */

interface Raw {
  transfers: Transfer[];
  ents: Map<string, Entity>;
  truncated: boolean;
  partial: boolean;
}
const sym = (s: string | null | undefined) => (s ?? "?").replace(/[^\w.$-]/g, "").slice(0, 12) || "?";

interface EsRow {
  hash: string;
  timeStamp: string;
  from: string;
  to: string;
  value: string;
  isError?: string;
  tokenSymbol?: string;
  tokenDecimal?: string;
  contractAddress?: string;
}
interface EsReply {
  status: string;
  message: string;
  result: EsRow[] | string;
}

const KEY_MSG = "Etherscan butuh ETHERSCAN_API_KEY. Buat kunci gratis di etherscan.io/apis, isi di Environment Variables Vercel, lalu deploy ulang.";
let esGate: Promise<void> = Promise.resolve();
/** Etherscan gratis dibatasi beberapa panggilan per detik: antre semua panggilan dengan jeda 400 ms. */
const throttle = () => {
  const run = esGate.then(() => new Promise<void>((r) => setTimeout(r, 400)));
  esGate = run;
  return run;
};

async function esPages(chain: FlowChain, addr: string, action: "txlist" | "txlistinternal" | "tokentx", maxPages: number, since: number): Promise<{ rows: EsRow[]; truncated: boolean }> {
  const key = process.env.ETHERSCAN_API_KEY;
  if (!key) throw new FlowError(KEY_MSG, 400);
  const rows: EsRow[] = [];
  for (let page = 1; page <= maxPages; page++) {
    let body: EsReply | null = null;
    for (let attempt = 0; attempt < 3 && !body; attempt++) {
      await throttle();
      const reply = await getJsonRetry<EsReply>(`https://api.etherscan.io/v2/api?chainid=${chain.chainId}&module=account&action=${action}&address=${addr}&page=${page}&offset=100&sort=desc&apikey=${key}`);
      const msg = typeof reply.result === "string" ? reply.result : reply.message;
      if (reply.status !== "1" && !Array.isArray(reply.result) && /rate limit|max calls/i.test(msg)) {
        await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
        continue;
      }
      body = reply;
    }
    if (!body) throw new FlowError("Batas permintaan Etherscan tercapai. Tunggu sebentar lalu coba lagi.", 429);
    if (body.status !== "1" || !Array.isArray(body.result)) {
      const msg = typeof body.result === "string" ? body.result : body.message;
      if (Array.isArray(body.result) || /no (transactions|records) found/i.test(body.message)) return { rows, truncated: false };
      if (/upgrade|not supported|free api access/i.test(msg)) throw new FlowError(`Paket Etherscan Anda tidak mencakup ${chain.name}. Upgrade paket Etherscan API atau pakai chain lain.`, 400);
      if (/invalid api key|missing/i.test(msg)) throw new FlowError("ETHERSCAN_API_KEY tidak valid. Periksa kunci di Environment Variables Vercel.", 400);
      throw new FlowError(`Etherscan: ${msg}`);
    }
    rows.push(...body.result);
    if (body.result.length < 100) return { rows, truncated: false };
    if (Number(body.result[body.result.length - 1].timeStamp) * 1000 < since) return { rows, truncated: false };
  }
  return { rows, truncated: true };
}

async function esRaw(chain: FlowChain, addr: string, mode: "both" | "out", since: number, maxPages: number, px: Record<string, number>): Promise<Raw> {
  const [txs, ints, toks] = await Promise.allSettled([esPages(chain, addr, "txlist", maxPages, since), esPages(chain, addr, "txlistinternal", maxPages, since), esPages(chain, addr, "tokentx", maxPages, since)]);
  const failed = [txs, ints, toks].filter((r): r is PromiseRejectedResult => r.status === "rejected");
  if (failed.length === 3) throw failed[0].reason;
  // salah konfigurasi (kunci/paket) harus terlihat jelas, bukan diam-diam jadi data kosong
  const config = failed.find((r) => r.reason instanceof FlowError && r.reason.status === 400);
  if (config) throw config.reason;
  const nativePx = px[chain.gecko] ?? null;
  const transfers: Transfer[] = [];
  const seen = new Set<string>();
  let truncated = false;
  const ok = <T,>(r: PromiseSettledResult<T>) => (r.status === "fulfilled" ? r.value : null);
  const push = (x: Transfer) => {
    if (mode === "out" && x.from !== addr) return;
    const key = `${x.hash}|${x.from}|${x.to}|${x.token}|${x.amount}`;
    if (seen.has(key)) return;
    seen.add(key);
    transfers.push(x);
  };
  for (const [res, kind] of [[ok(txs), "native"], [ok(ints), "internal"]] as const) {
    if (!res) continue;
    truncated ||= res.truncated;
    for (const r of res.rows) {
      const amount = units(r.value, 18);
      if (r.isError === "1" || !r.to || !(amount > 0)) continue;
      push({ hash: r.hash, t: Number(r.timeStamp) * 1000, from: r.from.toLowerCase(), to: r.to.toLowerCase(), symbol: chain.native, token: "native", amount, usd: nativePx != null ? amount * nativePx : null, kind });
    }
  }
  const tk = ok(toks);
  if (tk) {
    truncated ||= tk.truncated;
    const prices = await tokenPrices(chain, tk.rows.map((r) => (r.contractAddress ?? "").toLowerCase()).filter(Boolean), px);
    for (const r of tk.rows) {
      const amount = units(r.value, r.tokenDecimal ?? 18);
      const contract = (r.contractAddress ?? "").toLowerCase();
      if (!(amount > 0) || !contract) continue;
      const rate = prices.get(contract) ?? null;
      push({ hash: r.hash, t: Number(r.timeStamp) * 1000, from: r.from.toLowerCase(), to: r.to.toLowerCase(), symbol: sym(r.tokenSymbol), token: contract, amount, usd: rate != null ? amount * rate : null, kind: "erc20" });
    }
  }
  const ents = new Map<string, Entity>();
  for (const x of transfers) for (const a of [x.from, x.to]) if (!ents.has(a)) ents.set(a, entityOf(a));
  return { transfers: transfers.filter((x) => Number.isFinite(x.t)), ents, truncated, partial: failed.length > 0 };
}

/** Tron: transfer dari TronGrid + label Tronscan untuk lawan transaksi terbesar (sisanya dianggap wallet biasa). */
async function tronRawFor(addr: string, mode: "both" | "out", since: number, maxPages: number, trxPx: number | null): Promise<Raw> {
  const r = await tronRaw(addr, since, maxPages, trxPx);
  const transfers = r.transfers.filter((x) => mode === "both" || x.from === addr);
  const volume = new Map<string, number>();
  for (const x of transfers) for (const a of [x.from, x.to]) if (a !== addr) volume.set(a, (volume.get(a) ?? 0) + (x.usd ?? 0));
  const top = [...volume.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([a]) => a);
  const ents = new Map<string, Entity>();
  for (const a of top) ents.set(a, await tronEntity(a));
  return { transfers, ents, truncated: r.truncated, partial: r.partial };
}

/** Graf Tron dibangun dengan alamat heksa internal; sebelum dikirim ke klien kembalikan ke base58 (T...). */
function tronDisplay(g: FlowGraph): FlowGraph {
  const conv = (a: string | null) => (a && /^0x[0-9a-f]{40}$/.test(a) ? tronToBase58(a) : a);
  // teks kesimpulan memuat alamat pendek heksa ("0xd65f…baf6"); ganti dengan bentuk pendek base58 ("TXyz12…ab9c")
  const shortMap = new Map<string, string>();
  const note = (a: string | null) => {
    if (a && /^0x[0-9a-f]{40}$/.test(a)) shortMap.set(`${a.slice(0, 6)}…${a.slice(-4)}`, `${tronToBase58(a).slice(0, 6)}…${tronToBase58(a).slice(-4)}`);
  };
  for (const n of g.nodes) note(n.address);
  for (const e of g.edges) for (const t of e.txs) (note(t.from), note(t.to));
  const text = (x: string) => x.replace(/0x[0-9a-f]{4}…[0-9a-f]{4}/g, (m) => shortMap.get(m) ?? m);
  return {
    ...g,
    conclusion: text(g.conclusion),
    patterns: g.patterns.map((q) => ({ ...q, detail: text(q.detail) })),
    risk: { ...g.risk, reasons: g.risk.reasons.map(text) },
    coverage: { ...g.coverage, notes: g.coverage.notes.map(text) },
    params: { ...g.params, address: conv(g.params.address) ?? g.params.address },
    nodes: g.nodes.map((n) => ({ ...n, address: conv(n.address) })),
    destinations: g.destinations.map((d) => ({ ...d, address: conv(d.address) })),
    edges: g.edges.map((e) => ({ ...e, txs: e.txs.map((t) => ({ ...t, from: conv(t.from) ?? t.from, to: conv(t.to) ?? t.to })) })),
  };
}

/* ---------------------------------------------------------------- orkestrasi */

const RAW_TTL_ROOT = 15_000;
const RAW_TTL_HOP = 60_000;
const RAW_TTL_FAST = 120_000;
const BUDGET_MS = 24_000;
const MAX_EXTRA_FETCH = 22;

export async function pool<T>(items: T[], size: number, fn: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]);
  }));
}

async function getRaw(chain: FlowChain, addr: string, mode: "both" | "out", windowId: string, px: Record<string, number>, fast = false): Promise<Raw> {
  const since = Date.now() - WINDOWS[windowId as keyof typeof WINDOWS];
  const maxPages = fast ? (mode === "both" ? 2 : 1) : mode === "both" ? 6 : 2;
  const key = `flow:raw:${chain.id}:${addr}:${mode}:${windowId}${fast ? ":f" : ""}`;
  let fetchError: unknown;
  const { value, stale } = await cached(key, fast ? RAW_TTL_FAST : mode === "both" ? RAW_TTL_ROOT : RAW_TTL_HOP, async () => {
    try {
      if (chain.kind === "tron") return await tronRawFor(addr, mode, since, maxPages, px[chain.gecko] ?? null);
      return await esRaw(chain, addr, mode, since, maxPages, px);
    } catch (error) {
      fetchError = error;
      throw error;
    }
  });
  // data lama dari cache memori tidak boleh menyamar sebagai data baru (penting untuk waktu "terakhir diperbarui" snapshot);
  // pesan error aslinya (mis. kunci tidak valid) harus tetap sampai ke log
  if (stale) throw fetchError instanceof Error ? fetchError : new FlowError("Sumber data gagal; data lama tidak dipakai.", 502);
  return value;
}

/** Kontrak (router, vault, dst) bukan wallet orang: dijadikan muara, tidak diikuti lebih jauh. */
export async function isContract(chain: FlowChain, addr: string): Promise<boolean> {
  try {
    const code = await rpc<string>(chain.rpc, "eth_getCode", [addr, "latest"]);
    return typeof code === "string" && code !== "0x";
  } catch {
    return false;
  }
}

/** fast = mode snapshot: halaman lebih sedikit; maxExpand membatasi jumlah wallet yang diperluas per hop. */
export async function flowReport(params: FlowParams, opts: { fast?: boolean; maxExpand?: number } = {}): Promise<FlowGraph> {
  const chain = FLOW_CHAINS.find((c) => c.id === params.chain);
  if (!chain) throw new FlowError("chain tidak didukung", 400);
  const isTron = chain.kind === "tron";
  const rootIn = isTron ? tronToHex(params.address) : params.address.toLowerCase();
  if (!rootIn) throw new FlowError("Alamat tidak valid untuk chain ini", 400);
  const root = rootIn;
  if (isTron) params = { ...params, address: root };
  const started = Date.now();
  const px = await geckoPrices();

  const ents = new Map<string, Entity>();
  const out = new Map<string, Transfer[]>();
  let truncated = false;
  let partial = false;
  let failed = 0;

  const rootRaw = await getRaw(chain, root, "both", params.window, px, opts.fast);
  const inflows = rootRaw.transfers.filter((x) => x.to === root);
  out.set(root, rootRaw.transfers.filter((x) => x.from === root));
  for (const [a, e] of rootRaw.ents) mergeEntity(ents, a, e);
  truncated ||= rootRaw.truncated;
  partial ||= rootRaw.partial;

  const input = () => ({
    params,
    now: Date.now(),
    chainName: chain.name,
    explorer: chain.explorer,
    nativeSymbol: chain.native,
    inflows,
    out,
    entity: (a: string) => ents.get(a) ?? entityOf(a),
    expandCap: opts.maxExpand,
  });

  let { graph, needs } = buildFlow(input());
  let fetched = 0;
  for (let round = 0; round < params.depth && needs.length && fetched < MAX_EXTRA_FETCH; round++) {
    if (Date.now() - started > BUDGET_MS) {
      partial = true;
      break;
    }
    const batch = needs.filter((a) => !out.has(a)).slice(0, MAX_EXTRA_FETCH - fetched);
    fetched += batch.length;
    await pool(batch, 4, async (addr) => {
      try {
        if (!isTron && (await isContract(chain, addr))) {
          const cur = ents.get(addr);
          ents.set(addr, { label: cur?.label ?? null, kind: cur && cur.kind !== "wallet" ? cur.kind : "contract", contract: true });
          out.set(addr, []);
          return;
        }
        const r = await getRaw(chain, addr, "out", params.window, px, opts.fast);
        out.set(addr, r.transfers.filter((x) => x.from === addr));
        for (const [a, e] of r.ents) mergeEntity(ents, a, e);
        truncated ||= r.truncated;
        partial ||= r.partial;
      } catch (error) {
        // satu cabang gagal tidak boleh menjatuhkan seluruh graf; salah konfigurasi (400) tetap dilempar
        if (error instanceof FlowError && error.status === 400) throw error;
        out.set(addr, []);
        failed++;
        partial = true;
      }
    });
    ({ graph, needs } = buildFlow(input()));
  }

  graph.coverage.truncated = truncated;
  graph.coverage.partial = partial;
  graph.coverage.failed = failed;
  if (truncated) graph.coverage.notes.unshift("Wallet sangat aktif: riwayat dipangkas ke transaksi terbaru, sehingga jumlah bisa lebih kecil dari aslinya.");
  if (failed) graph.coverage.notes.unshift(`${failed} cabang gagal dimuat (batas API).`);
  return isTron ? tronDisplay(graph) : graph;
}

/** Membatasi lama proses supaya klien selalu menerima JSON (bukan halaman error mentah dari platform). */
export function withDeadline<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new FlowError("Waktu habis: sumber data terlalu lama menjawab. Coba lagi sebentar lagi.", 504)), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}
