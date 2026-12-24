/**
 * Data pasar yang sama untuk semua pengguna boleh disimpan CDN beberapa detik: 1000 pengguna membuka halaman yang sama
 * hanya memicu beberapa panggilan ke server dan sumber data gratis. Proxy ini tetap berjalan lebih dulu, jadi login dan blokir tetap berlaku.
 * Rute per-pengguna, admin, AI, dan yang mengubah data tidak termasuk.
 */
const SHARED_API = /^\/api\/(markets|coin|global|trending|history|memes|categories|search|btc|bitcoin|derivs|macro|defi|whales|dex|calendar|news|buzz|quant|crypto|onchain-flow|idx|dex|explorer|stocks)(\/|$)/;
const NOT_SHARED = /^\/api\/stocks\/(extract|news\/analyze)(\/|$)|^\/api\/quant\/selftest/;
export const CDN_CACHE = "public, s-maxage=30, stale-while-revalidate=300, stale-if-error=86400";
export const isSharedApi = (method: string, path: string) => method === "GET" && SHARED_API.test(path) && !NOT_SHARED.test(path);
