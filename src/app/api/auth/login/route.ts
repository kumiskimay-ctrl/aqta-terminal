import { NextResponse } from "next/server";
import { OAUTH_COOKIE, appUrl, googleAuthUrl, isSecure, pkceChallenge, randomToken } from "@/server/auth";

export async function GET(req: Request) {
  const base = appUrl(req);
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
