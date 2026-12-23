export type NewsGroup = "crypto" | "indonesia" | "global";

export interface NewsSource {
  id: string;
  /** Kode pendek di kolom sumber */
  code: string;
  name: string;
  group: NewsGroup;
  url: string;
}

export interface NewsItem {
  id: string;
  title: string;
  url: string;
  source: string;
  /** Waktu terbit, epoch ms */
  at: number;
  /** Deskripsi mentah dari feed (HTML/escape belum dibersihkan); hanya diisi bila diminta parseFeed. */
  summary?: string;
}

export interface NewsResponse {
  items: NewsItem[];
  /** Sumber yang gagal diambil pada pembaruan terakhir */
  failed: string[];
  at: number;
}

/** Feed RSS publik. Tambah baris untuk sumber lain; yang gagal dilewati tanpa menjatuhkan sisanya. */
export const NEWS_SOURCES: NewsSource[] = [
  { id: "cryptoslate", code: "CSL", name: "CryptoSlate", group: "crypto", url: "https://cryptoslate.com/feed/" },
  { id: "coindesk", code: "CDK", name: "CoinDesk", group: "crypto", url: "https://www.coindesk.com/arc/outboundfeeds/rss/" },
  { id: "cointelegraph", code: "CTG", name: "Cointelegraph", group: "crypto", url: "https://cointelegraph.com/rss" },
  { id: "decrypt", code: "DCR", name: "Decrypt", group: "crypto", url: "https://decrypt.co/feed" },
  { id: "theblock", code: "BLK", name: "The Block", group: "crypto", url: "https://www.theblock.co/rss.xml" },
  { id: "cnbcid", code: "CNI", name: "CNBC Indonesia", group: "indonesia", url: "https://www.cnbcindonesia.com/market/rss" },
  { id: "antara", code: "ANT", name: "Antara Ekonomi", group: "indonesia", url: "https://www.antaranews.com/rss/ekonomi.xml" },
  { id: "cnbc", code: "CNB", name: "CNBC Markets", group: "global", url: "https://www.cnbc.com/id/15839069/device/rss/rss.html" },
  { id: "investing", code: "INV", name: "Investing.com", group: "global", url: "https://www.investing.com/rss/news_25.rss" },
];

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decode(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/&#(x?)([0-9a-f]+);/gi, (_, hex: string, code: string) =>
      String.fromCodePoint(parseInt(code, hex ? 16 : 10)),
    )
    .replace(/&([a-z]+);/gi, (m, name: string) => ENTITIES[name.toLowerCase()] ?? m)
    .replace(/\s+/g, " ")
    .trim();
}

function field(block: string, tag: string): string {
  const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i"));
  return match ? decode(match[1]) : "";
}

/** Parser RSS 2.0 dan Atom tanpa dependensi: cukup judul, tautan, dan waktu terbit. */
export function parseFeed(xml: string, source: string, o: { summary?: boolean } = {}): NewsItem[] {
  const blocks = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) ?? [];
  const items: NewsItem[] = [];
  for (const block of blocks) {
    const title = field(block, "title");
    const url = field(block, "link") || (block.match(/<link[^>]*href="([^"]+)"/i)?.[1] ?? "");
    const at = Date.parse(field(block, "pubDate") || field(block, "published") || field(block, "updated"));
    if (!title || !/^https?:\/\//.test(url) || Number.isNaN(at)) continue;
    const raw = o.summary ? (block.match(/<(?:description|summary|content:encoded)(?:\s[^>]*)?>([\s\S]*?)<\/(?:description|summary|content:encoded)>/i)?.[1] ?? "") : "";
    items.push({ id: `${source}:${url}`, title, url, source, at, ...(raw ? { summary: raw.slice(0, 4000) } : {}) });
  }
  return items;
}

/** Apakah judul menyebut aset: simbol sebagai kata utuh, atau namanya. */
export function mentions(title: string, base: string, name: string): boolean {
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(`(^|[^A-Za-z0-9])\\$?${escape(base)}([^A-Za-z0-9]|$)`, "i").test(title)) return true;
  return name.length >= 4 && title.toLowerCase().includes(name.toLowerCase());
}
