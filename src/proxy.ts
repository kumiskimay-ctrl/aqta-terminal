import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, readSession } from "@/server/auth";

/** Semua halaman dan /api terkunci kecuali login, kebijakan privasi, ketentuan, alur OAuth, dan /api/cron (dijaga CRON_SECRET, bukan sesi). */
const PUBLIC = ["/login", "/privacy", "/terms", "/api/auth/", "/api/cron/"];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(p))) return NextResponse.next();

  const session = await readSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (session) {
    // Teruskan email ke server component lewat header yang tidak bisa dipalsukan klien.
    const headers = new Headers(req.headers);
    headers.set("x-aqta-user", encodeURIComponent(session.email));
    return NextResponse.next({ request: { headers } });
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Sesi habis. Silakan login lagi." }, { status: 401 });
  }
  const login = new URL("/login", req.url);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|manifest.webmanifest|robots.txt|logo-mark\\.png|logo-full\\.png).*)"],
};
