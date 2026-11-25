import { IDX_STOCKS } from "../data/idx";

export type AssetClass = "crypto" | "equity";

export interface Asset {
  /** Ticker seperti yang diketik dan ditampilkan: BTC, BBCA.JK, NASDAQ:AAPL */
  symbol: string;
  name: string;
  cls: AssetClass;
  /** Simbol dasar tanpa bursa atau akhiran: BTC, BBCA, AAPL */
  base: string;
  /** Simbol TradingView, format BURSA:SIMBOL */
  tv: string;
  /** Pasangan Binance untuk harga dan derivatif (dipakai Fase 2–3) */
  binance?: string;
  /** Simbol Trading Economics, mis. btcusd:cur atau bbca:ij */
  te?: string;
  /** ID CoinGecko */
  gecko?: string;
  /** Slug CoinMarketCap */
  cmc?: string;
  /** Path DefiLlama, mis. chain/bsc atau protocol/aave */
  llama?: string;
  /** ID proyek Token Terminal */
  tt?: string;
  /** Path token Uniswap: <chain>/<alamat | NATIVE> */
  uniswap?: string;
  /** Kontrak token di BNB Chain */
  bscToken?: string;
  /** true bila metadata ditebak dari ticker manual */
  inferred?: boolean;
}

/**
 * Aset yang ID-nya sudah dipetakan ke tiap platform.
 * Tambah baris di sini untuk aset lain; Fase 4 memindahkannya ke SQLite.
 */
export const KNOWN_ASSETS: Asset[] = [
  {
    symbol: "BTC",
    name: "Bitcoin",
    cls: "crypto",
    base: "BTC",
    tv: "BINANCE:BTCUSDT",
    binance: "BTCUSDT",
    te: "btcusd:cur",
    gecko: "bitcoin",
    cmc: "bitcoin",
    llama: "chain/bitcoin",
    tt: "bitcoin",
    uniswap: "ethereum/0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599", // WBTC
    bscToken: "0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c", // BTCB
  },
  {
    symbol: "ETH",
    name: "Ethereum",
    cls: "crypto",
    base: "ETH",
    tv: "BINANCE:ETHUSDT",
    binance: "ETHUSDT",
    te: "ethusd:cur",
    gecko: "ethereum",
    cmc: "ethereum",
    llama: "chain/ethereum",
    tt: "ethereum",
    uniswap: "ethereum/NATIVE",
    bscToken: "0x2170Ed0880ac9A755fd29B2688956BD959F933F8",
  },
  {
    symbol: "BNB",
    name: "BNB",
    cls: "crypto",
    base: "BNB",
    tv: "BINANCE:BNBUSDT",
    binance: "BNBUSDT",
    te: "bnbusd:cur",
    gecko: "binancecoin",
    cmc: "bnb",
    llama: "chain/bsc",
    uniswap: "bnb/NATIVE",
    bscToken: "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c", // WBNB
  },
  {
    symbol: "SOL",
    name: "Solana",
    cls: "crypto",
    base: "SOL",
    tv: "BINANCE:SOLUSDT",
    binance: "SOLUSDT",
    te: "solusd:cur",
    gecko: "solana",
    cmc: "solana",
    llama: "chain/solana",
    tt: "solana",
  },
  {
    symbol: "BBCA.JK",
    name: "Bank Central Asia",
    cls: "equity",
    base: "BBCA",
    tv: "IDX:BBCA",
    te: "bbca:ij",
  },
];

/** Watchlist awal kosong; pengguna mengisinya sendiri. */
export const DEFAULT_PINNED: string[] = [];

const BY_SYMBOL = new Map(KNOWN_ASSETS.map((a) => [a.symbol, a]));

/** Katalog untuk pencarian: aset bawaan, lalu 200 kripto teratas (diisi saat runtime), lalu emiten IDX. */
const CATALOG: Asset[] = [...KNOWN_ASSETS];

/** Tambah aset ke katalog. Simbol yang sudah ada tidak ditimpa, jadi urutan pendaftaran = prioritas. */
export function registerAssets(assets: Asset[]): void {
  for (const asset of assets) {
    if (BY_SYMBOL.has(asset.symbol)) continue;
    BY_SYMBOL.set(asset.symbol, asset);
    CATALOG.push(asset);
  }
}

export function catalog(): readonly Asset[] {
  return CATALOG;
}

/** `bbri` -> BBRI.JK, `link` -> LINK bila ada di katalog; selain itu huruf besar apa adanya. */
export function findSymbol(input: string): string {
  const upper = normalizeSymbol(input);
  if (BY_SYMBOL.has(upper)) return upper;
  return CATALOG.find((a) => a.base === upper)?.symbol ?? upper;
}

export interface CoinRow {
  id: string;
  symbol: string;
  name: string;
}

const STABLECOINS = new Set(["USDT", "USDC", "DAI", "USDE", "USDS", "FDUSD", "PYUSD", "USD1", "TUSD"]);

/** Baris CoinGecko (urut market cap) menjadi Asset. Simbol kembar: yang market cap-nya lebih besar menang. */
export function coinsToAssets(rows: CoinRow[]): Asset[] {
  return rows
    .filter((r) => r.id && r.symbol && looksLikeTicker(r.symbol))
    .map((r) => {
      const base = normalizeSymbol(r.symbol);
      const stable = STABLECOINS.has(base);
      return {
        symbol: base,
        name: r.name,
        cls: "crypto" as const,
        base,
        tv: stable ? `CRYPTOCAP:${base}` : `BINANCE:${base}USDT`,
        binance: stable ? undefined : `${base}USDT`,
        te: `${base.toLowerCase()}usd:cur`,
        gecko: r.id,
      };
    });
}

/** Awalan bursa TradingView yang berarti kripto; awalan lain dianggap saham. */
const CRYPTO_VENUES = new Set([
  "BINANCE",
  "BYBIT",
  "OKX",
  "COINBASE",
  "KRAKEN",
  "BITSTAMP",
  "KUCOIN",
  "MEXC",
  "GATEIO",
  "BITGET",
  "HYPERLIQUID",
  "CRYPTO",
  "CRYPTOCAP",
]);

export function normalizeSymbol(input: string): string {
  return input.trim().toUpperCase();
}

/** Bentuk yang diterima sebagai ticker manual: LINK, 1INCH, BBRI.JK, NASDAQ:AAPL, BYBIT:ETHUSDT.P */
export function looksLikeTicker(input: string): boolean {
  return /^[A-Z0-9][A-Z0-9._:!-]{0,23}$/i.test(input) && /[A-Z]/i.test(input);
}

export function isEvmAddress(input: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(input);
}

export function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function inferCrypto(base: string): Asset {
  return {
    symbol: base,
    name: "Kripto",
    cls: "crypto",
    base,
    tv: `BINANCE:${base}USDT`,
    binance: `${base}USDT`,
    te: `${base.toLowerCase()}usd:cur`,
    inferred: true,
  };
}

/**
 * Ubah ticker apa pun menjadi Asset.
 * - Aset dikenal: metadata lengkap.
 * - BURSA:SIMBOL: simbol TradingView dipakai apa adanya.
 * - XXXX.JK: saham IDX.
 * - Lainnya: dianggap kripto berpasangan USDT di Binance.
 */
export function resolveAsset(input: string): Asset {
  const symbol = normalizeSymbol(input);
  const known = BY_SYMBOL.get(symbol);
  if (known) return known;

  if (symbol.includes(":")) {
    const [venue, rest = ""] = symbol.split(":", 2);
    if (CRYPTO_VENUES.has(venue)) {
      const base = rest.replace(/\.P$/, "").replace(/(USDT|USDC|USD|PERP)$/, "") || rest;
      const parent = BY_SYMBOL.get(base) ?? inferCrypto(base);
      return { ...parent, symbol, tv: symbol };
    }
    return { symbol, name: `Saham ${venue}`, cls: "equity", base: rest, tv: symbol, inferred: true };
  }

  if (symbol.endsWith(".JK")) {
    const base = symbol.slice(0, -3);
    return {
      symbol,
      name: "Saham IDX",
      cls: "equity",
      base,
      tv: `IDX:${base}`,
      te: `${base.toLowerCase()}:ij`,
      inferred: true,
    };
  }

  return inferCrypto(symbol);
}

// Semua emiten IDX terdaftar sejak awal sebagai KODE.JK.
registerAssets(
  IDX_STOCKS.map(([code, name]) => ({
    symbol: `${code}.JK`,
    name,
    cls: "equity" as const,
    base: code,
    tv: `IDX:${code}`,
    te: `${code.toLowerCase()}:ij`,
  })),
);
