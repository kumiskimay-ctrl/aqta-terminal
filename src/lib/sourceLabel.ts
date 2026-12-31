/**
 * Label sumber untuk pelanggan: nama penyedia diganti istilah umum agar asal data tidak terlihat.
 * Dipakai di semua tempat yang menampilkan `source` dari server. Label kejujuran ("tidak resmi", "tertunda") tetap dipertahankan.
 */
const RULES: [RegExp, string][] = [
  [/KSEI(?:\s+(?:via|melalui))?(?:\s+idx\.co\.id)?/gi, "data kepemilikan resmi"],
  [/(?:Ringkasan Saham |Profil emiten )?idx\.co\.id/gi, "sumber resmi"],
  [/\bIDX resmi\b/gi, "sumber resmi"],
  [/Yahoo(?: Finance)?(?:\s+(?:fundamentals|IDR=X|\^[A-Z]+))?/gi, "sumber publik"],
  [/(?:Screener\s+)?TradingView|CoinGecko|DefiLlama|DexScreener|Blockscout|Etherscan/gi, "data pasar publik"],
  [/Binance(?:\s+(?:Futures|Spot|COIN-M|kline|depth|fundingRate|openInterestHist|premiumIndexKlines|exchangeInfo))?|OKX(?:\s+Rubik)?|Bybit|Deribit|Hyperliquid|Coinbase/gi, "bursa"],
];

export function publicSource(s: string | null | undefined): string {
  if (!s) return "";
  let t = s;
  for (const [rx, to] of RULES) t = t.replace(rx, to);
  // rapikan pengulangan akibat penggantian ("bursa + bursa", "sumber publik / sumber publik")
  const seen = new Set<string>();
  const parts = t.split(/\s*(?:\+|\/|,|;)\s*/).filter((p) => p && !seen.has(p.toLowerCase()) && !!seen.add(p.toLowerCase()));
  return parts.join(", ");
}
