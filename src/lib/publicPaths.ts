/** Semua halaman dan /api terkunci kecuali login, kebijakan privasi, ketentuan, alur OAuth, dan /api/cron (dijaga CRON_SECRET, bukan sesi). */
const PUBLIC = ["/login", "/harga", "/tentang", "/artikel", "/llms.txt", "/privacy", "/terms", "/opengraph-image", "/api/auth/", "/api/cron/", "/api/billing/notify", "/api/bot/health"];

/** Cocok persis atau di bawah prefix dengan batas "/", sehingga "/hargaX" atau "/login-apa-saja" tidak ikut publik. */
export const isPublic = (pathname: string) => PUBLIC.some((p) => (p.endsWith("/") ? pathname.startsWith(p) : pathname === p || pathname.startsWith(`${p}/`)));
