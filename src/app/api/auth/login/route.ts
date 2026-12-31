import { NextResponse } from "next/server";
import { limited } from "@/server/users";
import { OAUTH_COOKIE, appUrl, canonicalLoginUrl, googleAuthUrl, isSecure, pkceChallenge, randomToken } from "@/server/auth";

export async function GET(req: Request) {
  // Domain tambahan: mulai login dari domain utama supaya cookie dan alamat kembali dari Google cocok.
  const canon = canonicalLoginUrl(req.url, process.env.APP_URL, req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  if (canon) return NextResponse.redirect(canon);
  const base = appUrl(req);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (await limited("login", ip, 20, 600)) return NextResponse.redirect(`${base}/login?error=limit`);
  const state = randomToken();
  const nonce = randomToken();
  const verifier = randomToken();

  const res = NextResponse.redirect(
    googleAuthUrl({
      redirectUri: `${base}/api/auth/callback`,
      state,
      nonce,
      challenge: await pkceChallenge(verifier),
    }),
  );
  // Simpan state/nonce/verifier sebentar untuk dicocokkan saat Google mengembalikan pengguna.
  res.cookies.set(OAUTH_COOKIE, JSON.stringify({ state, nonce, verifier }), {
    httpOnly: true,
    secure: isSecure(req),
    sameSite: "lax",
    path: "/api/auth",
    maxAge: 600,
  });
  return res;
}
