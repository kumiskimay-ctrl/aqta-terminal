import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, readSession } from "@/server/auth";
import { isBlocked, limited, limitedLocal } from "@/server/users";
import { accessState, paywallOn } from "@/server/billing";
import { ECO_COOKIE, ECO_MAX_AGE, ECO_META, isCryptoPath, isEcosystem, isStocksPath, type Ecosystem } from "@/lib/ecosystem";

/** Tetap bisa dibuka walau langganan belum aktif. */
const UNPAID_OK = ["/langganan", "/api/billing/checkout", "/api/billing/qris", "/qris.jpg"];

import { CDN_CACHE, isSharedApi } from "@/lib/sharedApi";
import { isPublic } from "@/lib/publicPaths";
import { legacyHostRedirect } from "@/lib/legacyHost";

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const moved = legacyHostRedirect(req.headers.get("host"), req.method, pathname, req.nextUrl.search);
  if (moved) return NextResponse.redirect(moved, 308);
  if (isPublic(pathname)) {
    // Jalur publik tidak punya sesi: buang header identitas kiriman klien supaya tidak bisa dipakai menyamar.
    if (pathname.startsWith("/api/auth/")) {
      // Alur login tanpa sesi: batas per IP lewat Redis (dipakai bersama semua instance), gagal-terbuka bila Redis mati.
      const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "anon";
      if (await limited("auth", ip, 240, 60)) return NextResponse.json({ error: "Terlalu banyak permintaan." }, { status: 429 });
    }
    const h = new Headers(req.headers);
    h.delete("x-aqta-user");
    return NextResponse.next({ request: { headers: h } });
  }

  const session = await readSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (session && (await isBlocked(session.email))) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Akun ini ditangguhkan." }, { status: 403 });
    return NextResponse.redirect(new URL("/login?error=blokir", req.url));
  }
  if (session && pathname.startsWith("/api/") && limitedLocal(`api:${session.email}`, 900, 60_000)) {
    return NextResponse.json({ error: "Terlalu banyak permintaan. Coba lagi sebentar." }, { status: 429 });
  }
  let locked = false;
  if (session && paywallOn() && !UNPAID_OK.includes(pathname)) {
    const st = await accessState(session.email);
    if (st === "unknown") {
      const msg = "Status langganan sementara tidak bisa diperiksa. Coba lagi sebentar.";
      return pathname.startsWith("/api/")
        ? NextResponse.json({ error: msg }, { status: 503, headers: { "retry-after": "15" } })
        : new NextResponse(msg, { status: 503, headers: { "retry-after": "15", "content-type": "text/plain; charset=utf-8" } });
    }
    if (st === "no") {
      if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Langganan belum aktif. Buka /langganan." }, { status: 402 });
      // Halaman alat tetap bisa dibuka untuk dilihat, tetapi isinya terkunci (layout menampilkan kartu kunci). Data tetap ditolak di API (402).
      if (req.method !== "GET") return NextResponse.redirect(new URL("/langganan", req.url));
      locked = true;
    }
  }
  if (session) {
    // Teruskan email ke server component lewat header yang tidak bisa dipalsukan klien.
    const headers = new Headers(req.headers);
    headers.set("x-aqta-user", encodeURIComponent(session.email));
    headers.delete("x-aqta-locked");
    if (locked) headers.set("x-aqta-locked", "1");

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
  // Beranda untuk pengunjung tanpa sesi: tampilkan isi halaman depan langsung di "/" (status 200), bukan pengalihan, agar mesin pencari mengindeks aquantcore.com itu sendiri.
  if (pathname === "/" && req.method === "GET") return NextResponse.rewrite(new URL("/login", req.url));
  const res = NextResponse.redirect(new URL("/login", req.url));
  // Ingat bahwa pengunjung mau berlangganan, agar setelah login langsung ke sana.
  if (pathname === "/langganan") res.cookies.set("aqta_next", "langganan", { httpOnly: true, sameSite: "lax", path: "/api/auth", maxAge: 600 });
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|manifest.webmanifest|icons/|robots.txt|sitemap.xml|llms.txt|logo-mark\\.png|logo-full\\.png|notif-icon\\.png|notif-badge\\.png|cuan/|sw\\.js).*)"],
};
