import type { MetadataRoute } from "next";
import { ARTICLES } from "@/lib/articles";

const BASE = "https://aquantcore.com";
export default function sitemap(): MetadataRoute.Sitemap {
  const newest = ARTICLES.reduce((m, a) => (a.updated > m ? a.updated : m), "2026-12-30");
  return [
    { url: `${BASE}/login`, lastModified: new Date(`${newest}T00:00:00+07:00`), changeFrequency: "weekly", priority: 1 },
    { url: `${BASE}/artikel`, lastModified: new Date(`${newest}T00:00:00+07:00`), changeFrequency: "weekly", priority: 0.9 },
    ...ARTICLES.map((a) => ({ url: `${BASE}/artikel/${a.slug}`, lastModified: new Date(`${a.updated}T00:00:00+07:00`), changeFrequency: "monthly" as const, priority: 0.7 })),
    { url: `${BASE}/harga`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/tentang`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/privacy`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE}/terms`, changeFrequency: "yearly", priority: 0.3 },
  ];
}
