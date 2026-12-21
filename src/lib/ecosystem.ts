/** Dua ekosistem AQUANT LABS. Satu akun, dua ruang kerja. */
export type Ecosystem = "crypto" | "stocks";

export const ECO_COOKIE = "aqta_eco";
export const ECO_MAX_AGE = 60 * 60 * 24 * 365;

export const ECO_META: Record<Ecosystem, { label: string; home: string; tagline: string }> = {
  crypto: { label: "AQUANT CRYPTO", home: "/", tagline: "Pasar kripto, derivatif, on-chain, DeFi, dan makro" },
  stocks: { label: "AQUANT STOCKS", home: "/stocks", tagline: "Saham Bursa Efek Indonesia (BEI/IDX)" },
};

export const isEcosystem = (v: unknown): v is Ecosystem => v === "crypto" || v === "stocks";

export const isStocksPath = (pathname: string): boolean => pathname === "/stocks" || pathname.startsWith("/stocks/");

/** Awalan halaman kripto; mengunjunginya menandai ekosistem terakhir yang dipakai. */
const CRYPTO_PREFIXES = ["/charts", "/markets", "/bitcoin", "/derivs", "/alerts", "/dex", "/defi", "/wallet", "/macro", "/analyst", "/quant", "/tools", "/coin"];
export const isCryptoPath = (pathname: string): boolean => pathname === "/" || CRYPTO_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

export const ecoOfPath = (pathname: string): Ecosystem => (isStocksPath(pathname) ? "stocks" : "crypto");
