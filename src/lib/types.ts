/** Bentuk data yang dikirim route /api ke halaman. */

export interface Envelope {
  at: number;
  stale: boolean;
}

export interface MarketRow {
  id: string;
  symbol: string;
  name: string;
  rank: number | null;
  price: number | null;
  ch1h: number | null;
  ch24h: number | null;
  ch7d: number | null;
  volume: number | null;
  mcap: number | null;
  image?: string;
  ch30d?: number | null;
  ch1y?: number | null;
  fdv?: number | null;
  circulating?: number | null;
  maxSupply?: number | null;
  ath?: number | null;
  athChange?: number | null;
  /** Harga 7 hari terakhir per jam, untuk sparkline */
  spark?: number[];
}
export interface MarketsData extends Envelope {
  coins: MarketRow[];
}

export interface Point {
  t: number;
  v: number;
}
export interface DerivsDetail extends Envelope {
  symbol: string;
  mark: number;
  index: number;
  funding: number;
  nextFunding: number;
  price24h: number | null;
  volume24h: number | null;
  /** Open interest dalam USD */
  oi: number | null;
  oiHist: Point[];
  longShort: Point[];
  takerRatio: Point[];
  fundingHist: Point[];
}
export interface BoardRow {
  symbol: string;
  base: string;
  price: number;
  ch24h: number;
  funding: number;
  volume: number;
}
export interface DerivsBoard extends Envelope {
  rows: BoardRow[];
}

export interface DefiData extends Envelope {
  /** Nama sumber yang gagal dimuat */
  failed: string[];
  totals: { tvl: number | null; stables: number | null; dex24h: number | null; fees24h: number | null };
  chains: { name: string; tvl: number }[];
  protocols: { name: string; slug: string; category: string; tvl: number; ch1d: number | null; ch7d: number | null; chains: number }[];
  fees: { name: string; category: string; fees24h: number; fees7d: number | null; fees30d: number | null; rev24h: number | null }[];
  dexs: { name: string; vol24h: number; vol7d: number | null; ch1d: number | null }[];
  stables: { symbol: string; name: string; supply: number; price: number | null }[];
  pools: { id: string; name: string; network: string; dex: string; price: number | null; ch24h: number | null; vol24h: number | null; liquidity: number | null }[];
}

export interface BtcData extends Envelope {
  failed: string[];
  height: number | null;
  fees: { fast: number; halfHour: number; hour: number; economy: number } | null;
  mempool: { count: number; vsize: number } | null;
  /** Hashrate dalam EH/s */
  hashrate: number | null;
  difficulty: { progress: number; change: number; remainingBlocks: number; retargetAt: number } | null;
  fearGreed: { value: number; label: string; source?: string; history: Point[] } | null;
}

export interface WalletToken {
  symbol: string;
  amount: number;
  /** Nilai USD bila harganya diketahui */
  usd: number | null;
}
export interface WalletChain {
  id: string;
  name: string;
  ok: boolean;
  native: WalletToken | null;
  tokens: WalletToken[];
  /** Jumlah transaksi keluar (nonce) */
  txCount: number | null;
}
export interface WalletTx {
  chain: string;
  hash: string;
  at: number;
  from: string;
  to: string;
  value: number;
  symbol: string;
  failed: boolean;
}
export interface WalletData extends Envelope {
  address: string;
  chains: WalletChain[];
  totalUsd: number;
  /** null bila ETHERSCAN_API_KEY belum diisi */
  history: WalletTx[] | null;
}
