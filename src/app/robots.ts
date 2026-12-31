import type { MetadataRoute } from "next";

const ALLOW = ["/", "/login", "/harga", "/artikel", "/llms.txt", "/privacy", "/terms"];
/** Crawler mesin pencari dan asisten AI yang boleh membaca halaman publik. Area aplikasi dan /api tetap tertutup. */
const AI_BOTS = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Google-Extended", "Applebot-Extended"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: ALLOW, disallow: ["/api/"] },
      { userAgent: AI_BOTS, allow: ALLOW, disallow: ["/api/"] },
    ],
    sitemap: "https://aquantcore.com/sitemap.xml",
    host: "https://aquantcore.com",
  };
}
