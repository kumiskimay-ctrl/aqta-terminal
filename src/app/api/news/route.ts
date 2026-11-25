import { NEWS_SOURCES, parseFeed, type NewsItem, type NewsResponse } from "@/lib/news";

/** Gabungan feed RSS, disimpan di memori 3 menit. Sumber yang gagal memakai hasil terakhirnya. */
const TTL_MS = 3 * 60 * 1000;
const MAX_ITEMS = 200;

let cache: NewsResponse | null = null;
const lastGood = new Map<string, NewsItem[]>();

export const dynamic = "force-dynamic";

async function load(id: string, url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      headers: { "user-agent": "Mozilla/5.0 (aqta-terminal; personal RSS reader)", accept: "application/rss+xml, application/xml, text/xml, */*" },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return false;
    const items = parseFeed(await res.text(), id);
    if (!items.length) return false;
    lastGood.set(id, items);
    return true;
  } catch {
    return false;
  }
}

export async function GET() {
  if (cache && Date.now() - cache.at < TTL_MS) return Response.json(cache);

  const ok = await Promise.all(NEWS_SOURCES.map((s) => load(s.id, s.url)));
  const seen = new Set<string>();
  const items = [...lastGood.values()]
    .flat()
    .filter((item) => !seen.has(item.url) && seen.add(item.url))
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_ITEMS);

  cache = { items, failed: NEWS_SOURCES.filter((_, i) => !ok[i]).map((s) => s.name), at: Date.now() };
  return Response.json(cache);
}
