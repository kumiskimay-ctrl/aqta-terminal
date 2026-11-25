import type { Asset } from "./assets";

/** Konteks yang dipakai sebuah tautan: ticker aktif, wallet aktif, atau tidak ada (beranda). */
export type LinkMode = "ticker" | "wallet" | "home";

export interface ToolLink {
  url: string;
  mode: LinkMode;
  /** Alasan tool membuka beranda, bukan halaman konteks */
  note?: string;
  /** Teks yang disalin ke clipboard saat tool dibuka, untuk ditempel di pencarian tool itu */
  copy?: string;
}

export interface LaunchContext {
  asset: Asset;
  wallet: string | null;
}

export type ToolGroupId = "market" | "derivs" | "onchain" | "defi" | "macro";

export interface Tool {
  id: string;
  name: string;
  group: ToolGroupId;
  /** Huruf setelah tombol leader `g` */
  key: string;
  /** Kata kunci di command bar; yang pertama ditampilkan sebagai petunjuk */
  aliases: string[];
  resolve(ctx: LaunchContext): ToolLink;
}

export const TOOL_GROUPS: { id: ToolGroupId; label: string }[] = [
  { id: "market", label: "Harga & chart" },
  { id: "derivs", label: "Derivatif" },
  { id: "onchain", label: "On-chain & wallet" },
  { id: "defi", label: "DeFi & fundamental" },
  { id: "macro", label: "Makro & berita" },
];

// Host yang paling mungkin berubah dikumpulkan di sini.
const ARKHAM = "https://arkm.com";
const UNISWAP = "https://app.uniswap.org/explore/tokens";
const TOKEN_TERMINAL = "https://tokenterminal.com/explorer/projects";

const byTicker = (url: string): ToolLink => ({ url, mode: "ticker" });
const byWallet = (url: string): ToolLink => ({ url, mode: "wallet" });
const home = (url: string, note: string, copy?: string): ToolLink => ({ url, mode: "home", note, copy });

/** Beranda untuk tool kripto saat ID aset belum dipetakan atau asetnya saham. */
function cryptoFallback(asset: Asset, url: string): ToolLink {
  return asset.cls === "crypto"
    ? home(url, "ID belum dikenal, ticker disalin", asset.base)
    : home(url, "hanya untuk kripto");
}

export const TOOLS: Tool[] = [
  {
    id: "tradingview",
    name: "TradingView",
    group: "market",
    key: "t",
    aliases: ["tv", "tradingview"],
    resolve: ({ asset }) =>
      byTicker(`https://www.tradingview.com/chart/?symbol=${encodeURIComponent(asset.tv)}`),
  },
  {
    id: "coingecko",
    name: "CoinGecko",
    group: "market",
    key: "g",
    aliases: ["gecko", "coingecko"],
    resolve: ({ asset }) =>
      asset.gecko
        ? byTicker(`https://www.coingecko.com/en/coins/${asset.gecko}`)
        : cryptoFallback(asset, "https://www.coingecko.com/"),
  },
  {
    id: "coinmarketcap",
    name: "CoinMarketCap",
    group: "market",
    key: "m",
    aliases: ["cmc", "coinmarketcap"],
    resolve: ({ asset }) =>
      asset.cmc
        ? byTicker(`https://coinmarketcap.com/currencies/${asset.cmc}/`)
        : cryptoFallback(asset, "https://coinmarketcap.com/"),
  },
  {
    id: "bitbo",
    name: "Bitbo",
    group: "market",
    key: "o",
    aliases: ["bitbo"],
    resolve: () => home("https://bitbo.io/", "dasbor metrik BTC"),
  },
  {
    id: "coinglass",
    name: "CoinGlass",
    group: "derivs",
    key: "c",
    aliases: ["cg", "coinglass"],
    resolve: ({ asset }) =>
      asset.cls === "crypto"
        ? byTicker(`https://www.coinglass.com/currencies/${asset.base}`)
        : home("https://www.coinglass.com/", "hanya untuk kripto"),
  },
  {
    id: "glassnode",
    name: "Glassnode",
    group: "onchain",
    key: "n",
    aliases: ["gn", "glassnode"],
    resolve: ({ asset }) =>
      asset.cls === "crypto"
        ? byTicker(`https://studio.glassnode.com/charts/market.PriceUsdClose?a=${asset.base}`)
        : home("https://studio.glassnode.com/", "hanya untuk kripto"),
  },
  {
    id: "cryptoquant",
    name: "CryptoQuant",
    group: "onchain",
    key: "q",
    aliases: ["cq", "cryptoquant"],
    resolve: ({ asset }) =>
      asset.cls === "crypto"
        ? byTicker(`https://cryptoquant.com/asset/${asset.base.toLowerCase()}`)
        : home("https://cryptoquant.com/", "hanya untuk kripto"),
  },
  {
    id: "arkham",
    name: "Arkham",
    group: "onchain",
    key: "a",
    aliases: ["ark", "arkham"],
    resolve: ({ asset, wallet }) => {
      if (wallet) return byWallet(`${ARKHAM}/explorer/address/${wallet}`);
      if (asset.gecko) return byTicker(`${ARKHAM}/explorer/token/${asset.gecko}`);
      return home(`${ARKHAM}/`, "butuh wallet aktif");
    },
  },
  {
    id: "bscscan",
    name: "BscScan",
    group: "onchain",
    key: "b",
    aliases: ["bsc", "bscscan"],
    resolve: ({ asset, wallet }) => {
      if (wallet) return byWallet(`https://bscscan.com/address/${wallet}`);
      if (asset.bscToken) return byTicker(`https://bscscan.com/token/${asset.bscToken}`);
      return home("https://bscscan.com/", "butuh wallet aktif");
    },
  },
  {
    id: "debank",
    name: "DeBank",
    group: "onchain",
    key: "d",
    aliases: ["db", "debank"],
    resolve: ({ wallet }) =>
      wallet
        ? byWallet(`https://debank.com/profile/${wallet}`)
        : home("https://debank.com/", "butuh wallet aktif"),
  },
  {
    id: "defillama",
    name: "DefiLlama",
    group: "defi",
    key: "l",
    aliases: ["dl", "llama", "defillama"],
    resolve: ({ asset }) =>
      asset.llama
        ? byTicker(`https://defillama.com/${asset.llama}`)
        : cryptoFallback(asset, "https://defillama.com/"),
  },
  {
    id: "tokenterminal",
    name: "Token Terminal",
    group: "defi",
    key: "k",
    aliases: ["tt", "tokenterminal"],
    resolve: ({ asset }) =>
      asset.tt ? byTicker(`${TOKEN_TERMINAL}/${asset.tt}`) : cryptoFallback(asset, TOKEN_TERMINAL),
  },
  {
    id: "uniswap",
    name: "Uniswap",
    group: "defi",
    key: "u",
    aliases: ["uni", "uniswap"],
    resolve: ({ asset }) =>
      asset.uniswap ? byTicker(`${UNISWAP}/${asset.uniswap}`) : cryptoFallback(asset, UNISWAP),
  },
  {
    id: "fomo",
    name: "fomo.family",
    group: "defi",
    key: "f",
    aliases: ["fomo"],
    // fomo web belum punya URL token publik yang terdokumentasi.
    resolve: ({ asset }) =>
      asset.cls === "crypto"
        ? home("https://fomo.family/", "tanpa deep-link, ticker disalin", asset.base)
        : home("https://fomo.family/", "hanya untuk kripto"),
  },
  {
    id: "tradingeconomics",
    name: "Trading Economics",
    group: "macro",
    key: "e",
    aliases: ["te", "tradingeconomics"],
    resolve: ({ asset }) =>
      asset.te
        ? byTicker(`https://tradingeconomics.com/${asset.te}`)
        : home("https://tradingeconomics.com/", "simbol belum dikenal, ticker disalin", asset.base),
  },
  {
    id: "cryptoslate",
    name: "CryptoSlate",
    group: "macro",
    key: "s",
    aliases: ["cs", "news", "cryptoslate"],
    resolve: () => home("https://cryptoslate.com/news/", "feed berita"),
  },
];

const BY_ID = new Map(TOOLS.map((t) => [t.id, t]));

export function toolById(id: string): Tool | undefined {
  return BY_ID.get(id);
}

/** Cocokkan satu kata ke tool: alias persis, atau awalan alias yang hanya dimiliki satu tool. */
export function findTool(token: string): Tool | undefined {
  const q = token.toLowerCase();
  const exact = TOOLS.find((t) => t.aliases.includes(q));
  if (exact || q.length < 2) return exact;
  const prefixed = TOOLS.filter((t) => t.aliases.some((a) => a.startsWith(q)));
  return prefixed.length === 1 ? prefixed[0] : undefined;
}

/** Pisahkan URL menjadi host dan sisa path yang mudah dibaca. */
export function splitUrl(url: string): { host: string; path: string } {
  const u = new URL(url);
  const path = decodeURIComponent(u.pathname + u.search);
  return { host: u.host.replace(/^www\./, ""), path: path === "/" ? "" : path };
}

export function describeLink(link: ToolLink): string {
  const { host, path } = splitUrl(link.url);
  return link.note ? `${host}${path} (${link.note})` : `${host}${path}`;
}
