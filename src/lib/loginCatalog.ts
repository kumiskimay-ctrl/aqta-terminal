import { NAV, STOCKS_NAV, isParent, links, type NavCategory, type NavLink } from "./nav";

/**
 * Katalog alat untuk halaman login, diturunkan langsung dari menu aplikasi (NAV, STOCKS_NAV), jadi tidak bisa berbeda
 * dengan alat yang benar-benar ada. Nama penyedia data tidak boleh tampil di halaman publik, maka teks dibersihkan di sini.
 */
const SCRUB: [RegExp, string][] = [
  [/\s*\((?:Deribit)\)/gi, ""],
  [/\bDeribit\b/gi, "bursa opsi"],
  [/\bHyperliquid\b/gi, "bursa derivatif"],
  [/\bKSEI\b/g, "data resmi"],
  [/\bRSS publik\b/gi, "sumber publik"],
  [/\bYahoo(?: Finance)?\b/gi, "sumber publik"],
  [/\bCoinGecko\b/gi, "sumber publik"],
  [/\bTradingView\b/gi, "sumber publik"],
  [/\bBinance\b/gi, "bursa"],
  [/\bStockbit\b/gi, "sumber publik"],
];
export const scrub = (s: string): string => SCRUB.reduce((t, [re, to]) => t.replace(re, to), s).replace(/\s{2,}/g, " ").trim();

export interface CatItem { id: string; label: string; desc: string | null; icon: NavLink["icon"] }
export interface CatEntry { parent: string | null; items: CatItem[] }
export interface CatGroup { id: string; label: string; desc: string; icon: NavCategory["icon"]; entries: CatEntry[]; count: number }
export interface CatEco { id: "crypto" | "stocks"; name: string; tagline: string; groups: CatGroup[]; count: number }

function groupsOf(cats: NavCategory[]): CatGroup[] {
  return cats.map((c) => {
    const entries: CatEntry[] = [];
    const loose: CatItem[] = [];
    for (const e of c.entries) {
      if (isParent(e)) entries.push({ parent: scrub(e.label), items: e.children.map((l) => ({ id: l.id, label: scrub(l.label), desc: l.desc ? scrub(l.desc) : null, icon: l.icon })) });
      else loose.push({ id: e.id, label: scrub(e.label), desc: e.desc ? scrub(e.desc) : null, icon: e.icon });
    }
    if (loose.length) entries.unshift({ parent: null, items: loose });
    return { id: c.id, label: scrub(c.label), desc: scrub(c.desc ?? ""), icon: c.icon, entries, count: links(c).length };
  });
}

const make = (id: CatEco["id"], name: string, tagline: string, cats: NavCategory[]): CatEco => {
  const groups = groupsOf(cats);
  return { id, name, tagline, groups, count: groups.reduce((n, g) => n + g.count, 0) };
};
export const CATALOG: CatEco[] = [
  make("crypto", "AQUANT CRYPTO", "Pasar kripto, derivatif, on-chain, DeFi, dan makro dalam satu layar", NAV),
  make("stocks", "AQUANT STOCKS", "Saham Bursa Efek Indonesia dari data resmi dan publik", STOCKS_NAV),
];
export const CATALOG_TOTAL = CATALOG.reduce((n, e) => n + e.count, 0);
