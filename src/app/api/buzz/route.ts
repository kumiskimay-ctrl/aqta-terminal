import { parseFeed, type NewsItem } from "@/lib/news";
import { after } from "next/server";
import { cachedGists, generateGists } from "@/server/ai/buzzGist";
import { cached, failure } from "@/server/cache";

/**
 * Buzz influencer: berita yang menyebut tokoh berpengaruh (Elon Musk, Trump, CZ, Vitalik, Saylor, dll.)
 * bersama kripto/memecoin. Sumber: Google News RSS (untuk pembaca pribadi) + feed kripto.
 * Catatan: API X/Twitter tidak punya akses baca gratis, jadi tweet tidak diambil langsung.
 * Cache 45 detik (inti AI disimpan terpisah per judul).
 */
export const dynamic = "force-dynamic";

const PEOPLE: [string, RegExp][] = [
  ["Elon Musk", /\b(elon|musk)\b/i],
  ["Donald Trump", /\btrump\b/i],
  ["CZ", /\b(cz|changpeng)\b/i],
  ["Vitalik", /\bvitalik\b/i],
  ["Michael Saylor", /\bsaylor\b/i],
  ["Justin Sun", /\bjustin sun\b/i],
  ["BlackRock", /\bblackrock\b/i],
];

const QUERIES = [
  "Elon Musk crypto",
  "Elon Musk dogecoin OR memecoin",
  "Trump memecoin OR crypto",
  "memecoin surge",
  "Binance will list",
  "Coinbase listing roadmap",
  "crypto whale bought",
];

const FEEDS = ["https://cointelegraph.com/rss", "https://decrypt.co/feed", "https://cryptoslate.com/feed/"];

export interface BuzzItem extends NewsItem {
  people: string[];
  tickers: string[];
  tags: string[];
  /** inti satu baris (Indonesia), ada bila AI aktif dan judul sudah diringkas */
  gist?: string;
}
export interface BuzzData {
  at: number;
  stale: boolean;
  items: BuzzItem[];
}

const TAGS: [string, RegExp][] = [
  ["Listing", /\b(will list|to list|lists|listing|listed)\b/i],
  ["Memecoin", /\b(meme ?coin|memecoin|doge|shib|pepe|bonk|wif)\b/i],
  ["Whale", /\bwhale/i],
  ["ETF", /\betf\b/i],
  ["Hack", /\b(hack|exploit|drain)/i],
];

async function fetchText(url: string) {
  const res = await fetch(url, {
    headers: { "user-agent": "Mozilla/5.0 (aqta-terminal; personal RSS reader)" },
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(String(res.status));
  return res.text();
}

export async function GET() {
  try {
    const { value, at, stale } = await cached("buzz", 45_000, async () => {
      const urls = [
        ...QUERIES.map((q) => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}+when:3d&hl=en-US&gl=US&ceid=US:en`),
        ...FEEDS,
      ];
      const results = await Promise.allSettled(urls.map((u, i) => fetchText(u).then((x) => parseFeed(x, i < QUERIES.length ? "Google News" : new URL(u).hostname.replace("www.", "")))));
      const seen = new Set<string>();
      const items: BuzzItem[] = [];
      for (const r of results) {
        if (r.status !== "fulfilled") continue;
        for (const it of r.value) {
          const key = it.title.toLowerCase().slice(0, 80);
          if (seen.has(key)) continue;
          seen.add(key);
          const people = PEOPLE.filter(([, re]) => re.test(it.title)).map(([n]) => n);
          const tickers = [...new Set([...it.title.matchAll(/\$([A-Z][A-Z0-9]{1,9})\b/g)].map((m) => m[1]))];
          const tags = TAGS.filter(([, re]) => re.test(it.title)).map(([n]) => n);
          if (!people.length && !tickers.length && !tags.length) continue;
          // Google News menambahkan " - Nama Media" di akhir judul.
          const [title, outlet] = it.source === "Google News" ? splitOutlet(it.title) : [it.title, it.source];
          items.push({ ...it, title, source: outlet, people, tickers, tags });
        }
      }
      if (!items.length && results.every((r) => r.status === "rejected")) throw new Error("Feed berita tidak terjangkau");
      items.sort((a, b) => b.at - a.at);
      return { items: items.slice(0, 150) };
    });
    // Inti dibaca dari simpanan (murah) di setiap permintaan; judul baru diringkas AI setelah respons terkirim dan muncul di pembaruan berikutnya.
    const { gists, pending } = await cachedGists(value.items.map((i) => i.title));
    if (pending.length) after(() => generateGists(pending));
    const items = value.items.map((i) => (gists[i.title] ? { ...i, gist: gists[i.title] } : i));
    return Response.json({ ...value, items, at, stale } satisfies BuzzData);
  } catch (error) {
    return failure(error);
  }
}

function splitOutlet(title: string): [string, string] {
  const i = title.lastIndexOf(" - ");
  return i > 20 ? [title.slice(0, i), title.slice(i + 3)] : [title, "Google News"];
}
