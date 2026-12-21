import { parseIdxAnnouncements, wibYmd } from "@/lib/stocks/idxParse";
import { parseFeed, type NewsData, type NewsItem } from "@/lib/stocks/newsParse";
import { cached } from "./cache";

export type { NewsData, NewsItem };

/**
 * Berita pasar modal Indonesia dari RSS publik. Sumber dikonfigurasi lewat env NEWS_FEEDS ("nama|url" dipisah koma);
 * bila kosong dipakai daftar bawaan di bawah. Setiap sumber dilaporkan statusnya (berhasil/gagal), tidak disembunyikan.
 * Pengelompokan topik dan deteksi kode saham memakai aturan kata kunci, bukan LLM.
 */
const gnews = (q: string) => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=id&gl=ID&ceid=ID:id`;
const DEFAULT_FEEDS = [
  "Antara Bursa|https://www.antaranews.com/rss/ekonomi-bursa.xml",
  "CNBC Indonesia Market|https://www.cnbcindonesia.com/market/rss",
  // Cadangan: liputan media atas keterbukaan informasi BEI (dipakai karena situs idx.co.id sering memblokir server).
  `Google News: Keterbukaan BEI|${gnews("keterbukaan informasi emiten BEI saham when:2d")}`,
  `Google News: Saham IDX|${gnews("saham IHSG emiten when:1d")}`,
];
/** Header mirip peramban agar tidak langsung ditolak (403) oleh perlindungan bot situs. */
const BROWSER_HEADERS: Record<string, string> = {
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "accept-language": "id-ID,id;q=0.9,en;q=0.8",
  "sec-fetch-dest": "empty",
  "sec-fetch-mode": "cors",
  "sec-fetch-site": "same-origin",
};

export async function stockNews(known: Set<string>): Promise<NewsData> {
  const feeds = (process.env.NEWS_FEEDS ? process.env.NEWS_FEEDS.split(",") : DEFAULT_FEEDS).map((f) => f.trim()).filter(Boolean).map((f) => {
    const [name, ...u] = f.split("|");
    return { name: name.trim(), url: u.join("|").trim() };
  });
  /** Keterbukaan informasi resmi IDX (7 hari terakhir, maks 60). Alamat dapat diganti lewat IDX_ANN_URL; "off" mematikan. */
  const idxSource = async () => {
    const name = "IDX Keterbukaan Informasi";
    const base = process.env.IDX_ANN_URL || "https://www.idx.co.id/primary/ListedCompany/GetAnnouncement";
    if (base === "off") return null;
    try {
      const now = Date.now();
      const url = `${base}?kodeEmiten=&emitenType=*&indexFrom=0&pageSize=60&dateFrom=${wibYmd(now - 7 * 86_400_000)}&dateTo=${wibYmd(now)}&lang=id&keyword=`;
      const relay = process.env.IDX_RELAY_URL;
      const direct = () => fetch(url, { headers: { ...BROWSER_HEADERS, accept: "application/json, text/plain, */*", referer: "https://www.idx.co.id/id/perusahaan-tercatat/keterbukaan-informasi/" }, cache: "no-store", signal: AbortSignal.timeout(12_000) });
      /** Perantara gratis (mis. Cloudflare Worker milik sendiri) bila server langsung diblokir. */
      const viaRelay = () => fetch(`${relay}?u=${encodeURIComponent(url)}`, { headers: { "x-relay-key": process.env.IDX_RELAY_KEY ?? "" }, cache: "no-store", signal: AbortSignal.timeout(15_000) });
      let res = relay ? await viaRelay() : await direct();
      if (!res.ok && relay) res = await direct();
      if (!res.ok) throw new Error(`menjawab ${res.status}${relay ? " (via perantara)" : ""}`);
      const items = parseIdxAnnouncements(await res.json(), known);
      if (!items.length) throw new Error("tidak ada pengumuman");
      return { items, status: { name, ok: true, count: items.length } };
    } catch (e) {
      return { items: [] as NewsItem[], status: { name, ok: false, count: 0, error: e instanceof Error ? e.message : "gagal" } };
    }
  };
  const c = await cached("stock-news", 10 * 60_000, async () => {
    const results = await Promise.all([
      idxSource(),
      ...feeds.map(async (f) => {
        try {
          const res = await fetch(f.url, { headers: { ...BROWSER_HEADERS, "sec-fetch-site": "cross-site", accept: "application/rss+xml, application/xml, text/xml, */*" }, cache: "no-store", signal: AbortSignal.timeout(10_000) });
          if (!res.ok) throw new Error(`menjawab ${res.status}`);
          const items = parseFeed(await res.text(), f.name, known);
          if (!items.length) throw new Error("tidak ada artikel yang bisa dibaca");
          return { items, status: { name: f.name, ok: true, count: items.length } };
        } catch (e) {
          return { items: [] as NewsItem[], status: { name: f.name, ok: false, count: 0, error: e instanceof Error ? e.message : "gagal" } };
        }
      }),
    ]);
    const live = results.filter((r): r is NonNullable<typeof r> => r !== null);
    const idxItems = live.flatMap((r) => r.items).filter((i) => i.kind === "idx").slice(0, 40);
    const media = live.flatMap((r) => r.items).filter((i) => i.kind !== "idx");
    const items = [...idxItems, ...media].sort((a, b) => b.at - a.at).slice(0, 100);
    if (!items.length) throw new Error("Semua sumber berita gagal");
    return { items, sources: live.map((r) => r.status) };
  }).catch(() => null);
  if (!c) return { at: Date.now(), stale: true, items: [], sources: feeds.map((f) => ({ name: f.name, ok: false, count: 0, error: "gagal dimuat" })) };
  return { at: c.at, stale: c.stale, ...c.value };
}
