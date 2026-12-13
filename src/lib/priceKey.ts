/** Kunci harga yang dipakai bersama server dan klien: simbol, alamat kontrak token, atau id CoinGecko. */
export type KeyKind = "symbol" | "address" | "cg";
const EVM = /^0x[a-fA-F0-9]{40}$/;
const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/; // Solana dan sejenisnya (peka huruf besar/kecil)

export function parseKey(raw: string): { key: string; kind: KeyKind } | null {
  const s = (raw ?? "").trim();
  if (!s) return null;
  if (EVM.test(s)) return { key: s.toLowerCase(), kind: "address" };
  if (B58.test(s)) return { key: s, kind: "address" };
  const cg = /^cg:([a-z0-9-]{1,80})$/i.exec(s);
  if (cg) return { key: `cg:${cg[1].toLowerCase()}`, kind: "cg" };
  let sym = s.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (sym.endsWith("USDT") && sym.length > 4) sym = sym.slice(0, -4);
  return /^[A-Z0-9]{1,20}$/.test(sym) ? { key: sym, kind: "symbol" } : null;
}
