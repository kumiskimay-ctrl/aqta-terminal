import { labelOf } from "@/lib/labels";
import { buildFlow, WINDOWS, type Entity, type EntityKind, type FlowGraph, type FlowParams, type Transfer } from "@/lib/onchainFlow";
import { SCOUTS, scout, tagsOf, units, type ScoutAddress } from "./blockscout";
import { cached, getJson } from "./cache";
import { GECKO, geckoHeaders, rpc } from "./sources";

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
  gecko: string;
  host: string | null;
  chainId: number;
}

const CHAIN_IDS: Record<string, number> = { ethereum: 1, base: 8453, arbitrum: 42161, optimism: 10, polygon: 137 };
export const FLOW_CHAINS: FlowChain[] = [
  ...SCOUTS.map((c) => ({ id: c.id as string, name: c.name as string, native: c.native as string, explorer: c.explorer as string, gecko: c.gecko as string, host: c.host as string | null, chainId: CHAIN_IDS[c.id] })),
  { id: "bsc", name: "BNB Chain", native: "BNB", explorer: "https://bscscan.com", gecko: "binancecoin", host: null, chainId: 56 },
];

/* ---------------------------------------------------------------- label */

const BRIDGE_RE = /bridge|layerzero|stargate|across protocol|wormhole|synapse|orbiter|cbridge|celer|axelar|hop protocol|socket gateway|multichain|omni ?bridge|standard bridge|rootchain|predicate|gateway router|l1 gateway|delayed inbox/i;
const DEX_RE = /uniswap|sushi|pancake|curve\.fi|curve finance|1inch|paraswap|balancer|aerodrome|velodrome|camelot|trader joe|kyber|odos|0x exchange|0x: exchange|matcha|cow protocol|cowswap|jupiter|\bdex\b|swap router|swaprouter|universal router|aggregator|\brouter\b/i;
const CEX_RE = /binance|coinbase|kraken|okx|okex|bybit|kucoin|bitfinex|huobi|\bhtx\b|gate\.io|bitget|mexc|crypto\.com|gemini|bitstamp|upbit|bithumb|bitmart|poloniex|bitvavo|\bexchange\b/i;

function classify(label: string): EntityKind | null {
  if (BRIDGE_RE.test(label)) return "bridge";
  if (DEX_RE.test(label)) return "dex";
  if (CEX_RE.test(label)) return "cex";
  return null;
}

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

export interface BsAddr {
  hash: string;
  is_contract?: boolean | null;
  name?: string | null;
  ens_domain_name?: string | null;
  metadata?: ScoutAddress["metadata"];
}

export function entityOf(address: string, a?: BsAddr | null): Entity {
  const lower = address.toLowerCase();
  const contract = !!a?.is_contract;
  const known = labelOf(lower);
  if (known) return { label: known.name, kind: known.kind, contract };
  const kn = KNOWN[lower];
  if (kn) return { label: kn.name, kind: kn.kind, contract: contract || kn.kind !== "cex" };
  const label = (a ? tagsOf(a.metadata)[0] : null) ?? (contract ? a?.name : null) ?? a?.ens_domain_name ?? null;
  if (label) return { label, kind: classify(label) ?? (contract ? "contract" : "wallet"), contract };
  return { label: null, kind: contract ? "contract" : "wallet", contract };
}

function mergeEntity(map: Map<string, Entity>, address: string, next: Entity) {
  const cur = map.get(address);
  if (!cur) return void map.set(address, next);
  const useNext = !cur.label && !!next.label;
  map.set(address, { label: cur.label ?? next.label, kind: useNext ? next.kind : cur.kind === "wallet" && next.kind !== "wallet" ? next.kind : cur.kind, contract: cur.contract || next.contract });
}

/* ---------------------------------------------------------------- harga */

const GECKO_IDS = "ethereum,polygon-ecosystem-token,binancecoin,bitcoin,pancakeswap-token";
export async function geckoPrices(): Promise<Record<string, number>> {
  try {
    const { value } = await cached("flow:px", 120_000, () => getJson<Record<string, { usd?: number }>>(`${GECKO}/simple/price?ids=${GECKO_IDS}&vs_currencies=usd`, { headers: geckoHeaders() }));
    return Object.fromEntries(Object.entries(value).flatMap(([k, v]) => (typeof v.usd === "number" ? [[k, v.usd]] : [])));
  } catch {
    return {};
  }
}

/** Token BNB Chain yang harganya diketahui (Etherscan tidak memberi kurs). Lainnya disembunyikan sebagai "tanpa harga". */
const BSC_PRICED: Record<string, number | string> = {
  "0x55d398326f99059ff775485246999027b3197955": 1, // USDT
  "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d": 1, // USDC
  "0xe9e7cea3dedca5984780bafc599bd69add087d56": 1, // BUSD
  "0xc5f0f7b66764f6ec8c8dff7ba683102295e16409": 1, // FDUSD
  "0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c": "binancecoin", // WBNB
  "0x7130d2a12b9bcbfae4f2634d864a1ee1ce3ead9c": "bitcoin", // BTCB
  "0x2170ed0880ac9a755fd29b2688956bd959f933f8": "ethereum", // ETH
  "0x0e09fabb73bd3ade0a17ecc321fd13a19e81ce82": "pancakeswap-token", // CAKE
};

/* ---------------------------------------------------------------- Blockscout */

/** Panggil Blockscout dengan 2x ulang cepat bila server menjawab 5xx atau koneksi gagal (4xx tidak diulang). */
export async function scoutRetry<T>(host: string, path: string): Promise<T> {
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await scout<T>(host, path);
    } catch (error) {
      last = error;
      const msg = error instanceof Error ? error.message : "";
      const status = /menjawab (\d{3})/.exec(msg)?.[1];
      if (status && Number(status) < 500) throw error;
      if (attempt < 2) await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
  throw last;
}

interface Page<T> {
  items: T[];
  next_page_params: Record<string, string | number> | null;
}
interface BsTx {
  hash: string;
  timestamp: string;
  from: BsAddr;
  to: BsAddr | null;
  value: string;
  status: string | null;
  exchange_rate?: string | null;
}
interface BsTransfer {
  transaction_hash: string;
  timestamp: string;
  from: BsAddr;
  to: BsAddr;
  token: { address_hash: string; symbol: string | null; decimals: string | null; exchange_rate: string | null; type: string; reputation?: string | null };
  total: { value?: string; decimals?: string | null } | null;
}
interface BsInternal {
  transaction_hash: string;
  timestamp: string;
  from: BsAddr | null;
  to: BsAddr | null;
  value: string;
  success?: boolean | null;
}

async function pagesSince<T extends { timestamp: string }>(host: string, path: string, maxPages: number, since: number): Promise<{ items: T[]; truncated: boolean }> {
  const items: T[] = [];
  let q = "";
  for (let i = 0; i < maxPages; i++) {
    const page = await scoutRetry<Page<T>>(host, `${path}${q ? (path.includes("?") ? "&" : "?") + q : ""}`);
    items.push(...page.items);
    const last = page.items[page.items.length - 1];
    if (!page.next_page_params) return { items, truncated: false };
    // hasil diurutkan dari yang terbaru; berhenti begitu melewati batas periode
    if (last && Date.parse(last.timestamp) < since) return { items, truncated: false };
    q = new URLSearchParams(Object.entries(page.next_page_params).map(([k, v]) => [k, String(v)])).toString();
  }
  return { items, truncated: true };
}

interface Raw {
  transfers: Transfer[];
  ents: Map<string, Entity>;
  truncated: boolean;
  partial: boolean;
}

const sym = (s: string | null | undefined) => (s ?? "?").replace(/[^\w.$-]/g, "").slice(0, 12) || "?";

async function bsRaw(chain: FlowChain, addr: string, mode: "both" | "out", since: number, maxPages: number, nativePx: number | null): Promise<Raw> {
  const host = chain.host!;
  const f = mode === "out" ? "filter=from" : "";
  const withF = (p: string) => (f ? `${p}${p.includes("?") ? "&" : "?"}${f}` : p);
  const [txs, xfers, ints] = await Promise.allSettled([
    pagesSince<BsTx>(host, withF(`/addresses/${addr}/transactions`), maxPages, since),
    pagesSince<BsTransfer>(host, withF(`/addresses/${addr}/token-transfers?type=ERC-20`), maxPages, since),
    pagesSince<BsInternal>(host, withF(`/addresses/${addr}/internal-transactions`), maxPages, since),
  ]);
  if (txs.status === "rejected" && xfers.status === "rejected" && ints.status === "rejected") throw txs.reason;

  const transfers: Transfer[] = [];
  const ents = new Map<string, Entity>();
  const seen = new Set<string>();
  const ent = (a: BsAddr | null) => a && mergeEntity(ents, a.hash.toLowerCase(), entityOf(a.hash, a));
  const push = (x: Transfer) => {
    const key = `${x.hash}|${x.from}|${x.to}|${x.token}|${x.amount}`;
    if (seen.has(key)) return;
    seen.add(key);
    transfers.push(x);
  };
  let truncated = false;

  if (txs.status === "fulfilled") {
    truncated ||= txs.value.truncated;
    for (const t of txs.value.items) {
      ent(t.from);
      ent(t.to);
      const amount = units(t.value, 18);
      if (t.status !== "ok" || !t.to || !(amount > 0)) continue;
      const rate = t.exchange_rate ? Number(t.exchange_rate) : nativePx;
      push({ hash: t.hash, t: Date.parse(t.timestamp), from: t.from.hash.toLowerCase(), to: t.to.hash.toLowerCase(), symbol: chain.native, token: "native", amount, usd: rate != null && Number.isFinite(rate) ? amount * rate : null, kind: "native" });
    }
  }
  if (ints.status === "fulfilled") {
    truncated ||= ints.value.truncated;
    for (const t of ints.value.items) {
      ent(t.from);
      ent(t.to);
      const amount = units(t.value, 18);
      if (t.success === false || !t.from || !t.to || !(amount > 0)) continue;
      push({ hash: t.transaction_hash, t: Date.parse(t.timestamp), from: t.from.hash.toLowerCase(), to: t.to.hash.toLowerCase(), symbol: chain.native, token: "native", amount, usd: nativePx != null ? amount * nativePx : null, kind: "internal" });
    }
  }
  if (xfers.status === "fulfilled") {
    truncated ||= xfers.value.truncated;
    for (const t of xfers.value.items) {
      ent(t.from);
      ent(t.to);
      if (t.token.reputation === "scam") continue;
      const amount = units(t.total?.value, t.total?.decimals ?? t.token.decimals);
      if (!(amount > 0)) continue;
      const rate = t.token.exchange_rate ? Number(t.token.exchange_rate) : null;
      push({ hash: t.transaction_hash, t: Date.parse(t.timestamp), from: t.from.hash.toLowerCase(), to: t.to.hash.toLowerCase(), symbol: sym(t.token.symbol), token: t.token.address_hash.toLowerCase(), amount, usd: rate != null && Number.isFinite(rate) ? amount * rate : null, kind: "erc20" });
    }
  }
  return { transfers: transfers.filter((x) => Number.isFinite(x.t)), ents, truncated, partial: [txs, xfers, ints].some((r) => r.status === "rejected") };
}

/* ---------------------------------------------------------------- Etherscan v2 (BNB Chain) */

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

let esGate: Promise<void> = Promise.resolve();
const throttle = () => {
  const run = esGate.then(() => new Promise<void>((r) => setTimeout(r, 260)));
  esGate = run;
  return run;
};

async function esPages(chain: FlowChain, addr: string, action: "txlist" | "txlistinternal" | "tokentx", maxPages: number, since: number): Promise<{ rows: EsRow[]; truncated: boolean }> {
  const key = process.env.ETHERSCAN_API_KEY;
  if (!key) throw new FlowError("BNB Chain butuh ETHERSCAN_API_KEY. Isi di Environment Variables Vercel (kunci gratis dari etherscan.io/apis), lalu Redeploy.", 400);
  const rows: EsRow[] = [];
  for (let page = 1; page <= maxPages; page++) {
    await throttle();
    const body = await getJson<EsReply>(`https://api.etherscan.io/v2/api?chainid=${chain.chainId}&module=account&action=${action}&address=${addr}&page=${page}&offset=100&sort=desc&apikey=${key}`);
    if (body.status !== "1" || !Array.isArray(body.result)) {
      const msg = typeof body.result === "string" ? body.result : body.message;
      if (Array.isArray(body.result) || /no (transactions|records) found/i.test(body.message)) return { rows, truncated: false };
      if (/upgrade|not supported|free api access/i.test(msg)) throw new FlowError("Paket Etherscan Anda tidak mencakup BNB Chain. Upgrade paket Etherscan API atau pakai chain lain.", 400);
      if (/rate limit/i.test(msg)) throw new FlowError("Batas permintaan Etherscan tercapai. Tunggu sebentar lalu Refresh.", 429);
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
  const bnb = px.binancecoin ?? null;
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
      push({ hash: r.hash, t: Number(r.timeStamp) * 1000, from: r.from.toLowerCase(), to: r.to.toLowerCase(), symbol: "BNB", token: "native", amount, usd: bnb != null ? amount * bnb : null, kind });
    }
  }
  const tk = ok(toks);
  if (tk) {
    truncated ||= tk.truncated;
    for (const r of tk.rows) {
      const amount = units(r.value, r.tokenDecimal ?? 18);
      const contract = (r.contractAddress ?? "").toLowerCase();
      if (!(amount > 0) || !contract) continue;
      const p = BSC_PRICED[contract];
      const rate = typeof p === "number" ? p : typeof p === "string" ? (px[p] ?? null) : null;
      push({ hash: r.hash, t: Number(r.timeStamp) * 1000, from: r.from.toLowerCase(), to: r.to.toLowerCase(), symbol: sym(r.tokenSymbol), token: contract, amount, usd: rate != null ? amount * rate : null, kind: "erc20" });
    }
  }
  const ents = new Map<string, Entity>();
  for (const x of transfers) for (const a of [x.from, x.to]) if (!ents.has(a)) ents.set(a, entityOf(a));
  return { transfers: transfers.filter((x) => Number.isFinite(x.t)), ents, truncated, partial: failed.length > 0 };
}

/* ---------------------------------------------------------------- orkestrasi */

const RAW_TTL_ROOT = 15_000;
const RAW_TTL_HOP = 60_000;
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
  const maxPages = fast ? 2 : mode === "both" ? 6 : 2;
  const nativePx = px[chain.gecko] ?? null;
  const key = `flow:raw:${chain.id}:${addr}:${mode}:${windowId}${fast ? ":f" : ""}`;
  const { value, stale } = await cached(key, mode === "both" ? RAW_TTL_ROOT : RAW_TTL_HOP, () => (chain.host ? bsRaw(chain, addr, mode, since, maxPages, nativePx) : esRaw(chain, addr, mode, since, maxPages, px)));
  // data lama dari cache memori tidak boleh menyamar sebagai data baru (penting untuk waktu "terakhir diperbarui" snapshot)
  if (stale) throw new FlowError("Sumber data gagal; data lama tidak dipakai.", 502);
  return value;
}

async function isBscContract(addr: string): Promise<boolean> {
  try {
    const code = await rpc<string>("https://bsc-rpc.publicnode.com", "eth_getCode", [addr, "latest"]);
    return typeof code === "string" && code !== "0x";
  } catch {
    return false;
  }
}

/** fast = mode radar: maksimal 2 halaman per jenis transaksi supaya cepat (riwayat terbaru saja). */
export async function flowReport(params: FlowParams, opts: { fast?: boolean } = {}): Promise<FlowGraph> {
  const chain = FLOW_CHAINS.find((c) => c.id === params.chain);
  if (!chain) throw new FlowError("chain tidak didukung", 400);
  const root = params.address.toLowerCase();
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
        if (!chain.host && (await isBscContract(addr))) {
          // kontrak (router, vault, dst) bukan wallet: jadikan muara dan jangan ikuti lebih jauh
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
        // satu cabang gagal tidak boleh menjatuhkan seluruh graf; tandai sebagian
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
  if (failed) graph.coverage.notes.unshift(`${failed} cabang gagal dimuat (batas API); coba Refresh.`);
  if (!chain.host) graph.coverage.notes.push("BNB Chain: token di luar daftar harga dikenal (stablecoin, WBNB, BTCB, ETH, CAKE) disembunyikan karena tanpa harga.");
  return graph;
}

/** Membatasi lama proses supaya klien selalu menerima JSON (bukan halaman error mentah dari platform). */
export function withDeadline<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new FlowError("Waktu habis: sumber data terlalu lama menjawab. Coba Refresh sebentar lagi.", 504)), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}
