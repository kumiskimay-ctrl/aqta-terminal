/** Alamat vercel.app lama yang dialihkan ke domain utama. Alamat deployment/preview lain tidak disentuh. */
export const CANONICAL_HOST = "aquantcore.com";
const LEGACY = new Set(["aquant-core.vercel.app", "aquant-labs.vercel.app", "aqta-terminal.vercel.app", "www.aquantcore.com"]);

/**
 * URL tujuan bila permintaan datang lewat alamat lama; null bila tidak perlu dialihkan.
 * Hanya halaman (GET/HEAD) yang dialihkan: /api/ dibiarkan supaya cron, webhook, dan callback login tidak putus
 * (pengalihan bisa menghilangkan header Authorization).
 */
export function legacyHostRedirect(host: string | null, method: string, pathname: string, search: string): string | null {
  const h = (host ?? "").toLowerCase().replace(/:\d+$/, "");
  if (!LEGACY.has(h)) return null;
  if (method !== "GET" && method !== "HEAD") return null;
  if (pathname.startsWith("/api/")) return null;
  return `https://${CANONICAL_HOST}${pathname}${search}`;
}
