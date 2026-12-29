import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: ["/", "/login", "/harga", "/privacy", "/terms"], disallow: ["/api/"] }], sitemap: "https://aquantcore.com/sitemap.xml", host: "https://aquantcore.com" };
}
