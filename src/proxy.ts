import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, readSession } from "@/server/auth";
import { isBlocked, limitedLocal } from "@/server/users";
import { hasAccess, paywallOn } from "@/server/billing";
import { ECO_COOKIE, ECO_MAX_AGE, ECO_META, isCryptoPath, isEcosystem, isStocksPath, type Ecosystem } from "@/lib/ecosystem";

/** Semua halaman dan /api terkunci kecuali login, kebijakan privasi, ketentuan, alur OAuth, dan /api/cron (dijaga CRON_SECRET, bukan sesi). */
const PUBLIC = ["/login", "/harga", "/privacy", "/terms", "/api/auth/", "/api/cron/", "/api/billing/notify"];
/** Tetap bisa dibuka walau langganan belum aktif. */
const UNPAID_OK = ["/langganan", "/api/billing/checkout"];

import { CDN_CACHE, isSharedApi } from "@/lib/sharedApi";

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(p))) return NextResponse.next();

  const session = await readSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (session && (await isBlocked(session.email))) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Akun ini ditangguhkan." }, { status: 403 });
    return NextResponse.redirect(new URL("/login?error=blokir", req.url));
  }
  if (session && pathname.startsWith("/api/") && limitedLocal(`api:${session.email}`, 900, 60_000)) {
    return NextResponse.json({ error: "Terlalu banyak permintaan. Coba lagi sebentar." }, { status: 429 });
  }
  if (session && paywallOn() && !UNPAID_OK.includes(pathname) && !(await hasAccess(session.email))) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Langganan belum aktif. Buka /langganan." }, { status: 402 });
    return NextResponse.redirect(new URL("/langganan", req.url));
  }
  if (session) {
    // Teruskan email ke server component lewat header yang tidak bisa dipalsukan klien.
    const headers = new Headers(req.headers);
    headers.set("x-aqta-user", encodeURIComponent(session.email));

    // Ekosistem: pertama kali masuk ke pemilihan; selanjutnya "/" membuka ekosistem terakhir yang dipakai.
    const isPage = !pathname.startsWith("/api/") && req.method === "GET";
    const eco = req.cookies.get(ECO_COOKIE)?.value;
    if (pathname === "/" && isPage) {
      if (!isEcosystem(eco)) return NextResponse.redirect(new URL("/ecosystem", req.url));
      if (eco === "stocks") return NextResponse.redirect(new URL(ECO_META.stocks.home, req.url));
    }
    const res = NextResponse.next({ request: { headers } });
    if (isSharedApi(req.method, pathname)) res.headers.set("Cache-Control", CDN_CACHE);
    const visited: Ecosystem | null = !isPage ? null : isStocksPath(pathname) ? "stocks" : isCryptoPath(pathname) ? "crypto" : null;
    if (visited && visited !== eco) res.cookies.set(ECO_COOKIE, visited, { httpOnly: true, secure: req.nextUrl.protocol === "https:", sameSite: "lax", path: "/", maxAge: ECO_MAX_AGE });
    return res;
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Sesi habis. Silakan login lagi." }, { status: 401 });
  }
  const res = NextResponse.redirect(new URL("/login", req.url));
  // Ingat bahwa pengunjung mau berlangganan, agar setelah login langsung ke sana.
  if (pathname === "/langganan") res.cookies.set("aqta_next", "langganan", { httpOnly: true, sameSite: "lax", path: "/api/auth", maxAge: 600 });
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|manifest.webmanifest|robots.txt|logo-mark\\.png|logo-full\\.png|sw\\.js).*)"],
};
