import { NextResponse, type NextRequest } from "next/server";
import {
  OAUTH_COOKIE,
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  appUrl,
  createSession,
  exchangeCode,
  isAllowed,
  isSecure,
} from "@/server/auth";

function fail(req: NextRequest, reason: string) {
  const res = NextResponse.redirect(`${appUrl(req)}/login?error=${reason}`);
  res.cookies.delete({ name: OAUTH_COOKIE, path: "/api/auth" });
  return res;
}

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const code = params.get("code");
  const state = params.get("state");

  let saved: { state?: string; nonce?: string; verifier?: string } = {};
  try {
    saved = JSON.parse(req.cookies.get(OAUTH_COOKIE)?.value ?? "{}");
  } catch {}

  if (params.get("error")) return fail(req, "batal");
  if (!code || !state || !saved.state || state !== saved.state || !saved.nonce || !saved.verifier) {
    return fail(req, "sesi");
  }

  let profile;
  try {
    profile = await exchangeCode({
      code,
      redirectUri: `${appUrl(req)}/api/auth/callback`,
      verifier: saved.verifier,
      nonce: saved.nonce,
    });
  } catch (e) {
    console.error("[auth] gagal menukar kode:", e);
    return fail(req, "google");
  }

  if (!profile.emailVerified || !isAllowed(profile.email)) {
    console.warn(`[auth] ditolak: ${profile.email}`);
    return fail(req, "ditolak");
  }

  const res = NextResponse.redirect(`${appUrl(req)}/`);
  res.cookies.delete({ name: OAUTH_COOKIE, path: "/api/auth" });
  res.cookies.set(SESSION_COOKIE, await createSession(profile), {
    httpOnly: true,
    secure: isSecure(req),
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return res;
}
