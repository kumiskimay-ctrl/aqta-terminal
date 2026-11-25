/**
 * Label alamat publik yang dikenal luas (bursa, market maker, treasury).
 * Daftar ini tidak lengkap; tambahkan alamat lain sesuai kebutuhan. Huruf kecil semua.
 */
export const ADDRESS_LABELS: Record<string, { name: string; kind: "cex" | "mm" | "fund" | "issuer" | "whale" | "burn" }> = {
  "0x28c6c06298d514db089934071355e5743bf21d60": { name: "Binance 14", kind: "cex" },
  "0x21a31ee1afc51d94c2efccaa2092ad1028285549": { name: "Binance 15", kind: "cex" },
  "0xdfd5293d8e347dfe59e90efd55b2956a1343963d": { name: "Binance 16", kind: "cex" },
  "0xf977814e90da44bfa03b6295a0616a897441acec": { name: "Binance 8", kind: "cex" },
  "0xbe0eb53f46cd790cd13851d5eff43d12404d33e8": { name: "Binance 7", kind: "cex" },
  "0x5a52e96bacdabb82fd05763e25335261b270efcb": { name: "Binance 28", kind: "cex" },
  "0x71660c4005ba85c37ccec55d0c4493e66fe775d3": { name: "Coinbase 1", kind: "cex" },
  "0xa9d1e08c7793af67e9d92fe308d5697fb81d3e43": { name: "Coinbase 10", kind: "cex" },
  "0x503828976d22510aad0201ac7ec88293211d23da": { name: "Coinbase 2", kind: "cex" },
  "0x2910543af39aba0cd09dbb2d50200b3e800a63d2": { name: "Kraken 1", kind: "cex" },
  "0x6cc5f688a315f3dc28a7781717a9a798a59fda7b": { name: "OKX", kind: "cex" },
  "0x5041ed759dd4afc3a72b8192c143f72f4724081a": { name: "OKX 7", kind: "cex" },
  "0xf89d7b9c864f589bbf53a82105107622b35eaa40": { name: "Bybit", kind: "cex" },
  "0x77134cbc06cb00b66f4c7e623d5fdbf6777635ec": { name: "Bitfinex Hot", kind: "cex" },
  "0x0d0707963952f2fba59dd06f2b425ace40b492fe": { name: "Gate.io", kind: "cex" },
  "0x40b38765696e3d5d8d9d834d8aad4bb6e418e489": { name: "Robinhood", kind: "cex" },
  "0xdbf5e9c5206d0db70a90108bf936da60221dc080": { name: "Wintermute", kind: "mm" },
  "0x3ddfa8ec3052539b6c9549f12cea2c295cff5296": { name: "Justin Sun", kind: "whale" },
  "0x5754284f345afc66a98fbb0a0afe71e0f007b949": { name: "Tether Treasury", kind: "issuer" },
  "0x0000000000000000000000000000000000000000": { name: "Mint / burn", kind: "burn" },
};

export function labelOf(address: string | null | undefined) {
  if (!address) return null;
  return ADDRESS_LABELS[address.toLowerCase()] ?? null;
}
