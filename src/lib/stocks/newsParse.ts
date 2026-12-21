/** Parser RSS murni (tanpa I/O) untuk berita saham. Pengelompokan topik memakai aturan kata kunci, bukan LLM. */
export interface NewsItem {
  title: string;
  link: string;
  source: string;
  at: number;
  topics: string[];
  tickers: string[];
  /** ringkasan dari RSS, bila ada; dipakai sebagai masukan AI */
  summary?: string;
  /** "idx" = keterbukaan informasi resmi di idx.co.id; selain itu berita media */
  kind?: "berita" | "idx";
  /** kode emiten penerbit (khusus keterbukaan informasi IDX) */
  code?: string;
}

/** Hasil analisis AI otomatis satu berita (disimpan di server, dibaca semua pengguna). */
export interface NewsAi {
  ringkasan: string;
  sentimen: "positif" | "netral" | "negatif";
  sentimen_alasan: string;
  materialitas: "rendah" | "sedang" | "tinggi";
  jenis: string;
  saham: { kode: string; alasan: string }[];
  dampak: string[];
  risiko: string[];
  keyakinan: "rendah" | "sedang" | "tinggi";
  /** nama model, atau "aturan" untuk pengumuman rutin yang tidak dikirim ke AI */
  model: string;
  at: number;
}
const TOPICS: [string, RegExp][] = [
  ["Aksi korporasi", /\b(akuisisi|merger|rights issue|right issue|buyback|stock split|tender offer|ipo|delisting|private placement|hmetd)\b/i],
  ["Dividen", /\bdividen\b/i],
  ["Laporan keuangan", /\b(laba bersih|rugi bersih|laporan keuangan|kinerja kuartal|pendapatan naik|pendapatan turun|laba naik|laba turun|laba tumbuh)\b/i],
  ["Kepemilikan", /\b(laporan kepemilikan|perubahan kepemilikan|kepemilikan saham|ownership|share ownership)\b/i],
  ["Regulasi", /\b(ojk|bei|idx|suspensi|suspend|unusual market activity|uma|fca|notasi khusus)\b/i],
  ["Makro", /\b(bi rate|suku bunga|inflasi|rupiah|the fed|fomc|apbn|pdb)\b/i],
  ["Komoditas", /\b(batu bara|nikel|cpo|minyak|emas|timah)\b/i],
];

export const topicsOf = (text: string) => TOPICS.filter(([, re]) => re.test(text)).map(([n]) => n);

const unescape = (s: string) =>
  s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/<[^>]+>/g, "").trim();
const tag = (block: string, name: string) => unescape(block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"))?.[1] ?? "");

/** Kode saham hanya dikenali bila diketik dalam kurung/ticker eksplisit, mis. (BBCA) atau "BBCA.JK", dan ada di daftar emiten. */
export function parseFeed(xml: string, source: string, known: Set<string>): NewsItem[] {
  const items: NewsItem[] = [];
  for (const m of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    const b = m[0];
    const title = tag(b, "title");
    const link = tag(b, "link");
    const at = Date.parse(tag(b, "pubDate"));
    if (!title || !/^https?:\/\//.test(link) || !Number.isFinite(at)) continue;
    const tickers = new Set<string>();
    for (const t of title.matchAll(/\(([A-Z]{4})\)|\b([A-Z]{4})\.JK\b/g)) {
      const c = t[1] ?? t[2];
      if (known.has(c)) tickers.add(c);
    }
    const summary = tag(b, "description").slice(0, 600);
    items.push({ title, link, source, at, summary, tickers: [...tickers], topics: TOPICS.filter(([, re]) => re.test(title)).map(([n]) => n) });
  }
  return items;
}


export interface NewsData {
  at: number;
  stale: boolean;
  items: NewsItem[];
  sources: { name: string; ok: boolean; count: number; error?: string }[];
  /** analisis AI otomatis per tautan berita */
  ai?: Record<string, NewsAi>;
  aiStatus?: { enabled: boolean; analyzed: number; pending: number; failed: number; total: number; error?: string };
}
