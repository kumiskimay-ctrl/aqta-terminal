import { SignJWT, createRemoteJWKSet, jwtVerify } from "jose";

/**
 * Login Google tanpa library auth: alur OAuth "authorization code" + PKCE,
 * lalu sesi disimpan sebagai JWT bertanda tangan di cookie httpOnly.
 * Hanya email di ALLOWED_EMAILS yang boleh masuk; daftar ini dicek ulang di
 * setiap permintaan, jadi menghapus email dari env langsung mencabut akses.
 */

export const SESSION_COOKIE = "aqta_session";
export const OAUTH_COOKIE = "aqta_oauth";

const SESSION_HOURS = Number(process.env.SESSION_HOURS) || 24 * 7;
export const SESSION_MAX_AGE = SESSION_HOURS * 3600;

export interface Session {
  email: string;
  name: string;
  picture?: string;
}

function secretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET belum diisi atau kurang dari 32 karakter.");
  }
  return new TextEncoder().encode(secret);
}

export function allowedEmails(): Set<string> {
  return new Set(
    (process.env.ALLOWED_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * ALLOWED_EMAILS: daftar email dipisah koma. "*" = semua akun Google boleh masuk (publik).
 * "@domain.com" = semua email di domain itu.
 */
export function isAllowed(email: string | undefined): boolean {
  if (!email) return false;
  const e = email.toLowerCase();
  const list = allowedEmails();
  return list.has("*") || list.has(e) || list.has(e.slice(e.indexOf("@")));
}

/** Alamat publik aplikasi. Wajib di produksi agar redirect URI cocok dengan Google. */
export function appUrl(req: Request): string {
  const fromEnv = process.env.APP_URL?.replace(/\/+$/, "");
  return fromEnv || new URL(req.url).origin;
}

/** Bila login dimulai dari alamat lain (mis. domain tambahan), kembalikan alamat login di domain utama agar cookie OAuth dan alamat kembali dari Google sama. */
export function canonicalLoginUrl(reqUrl: string, appUrlEnv: string | undefined, hostHeader?: string | null): string | null {
  const base = appUrlEnv?.replace(/\/+$/, "");
  if (!base) return null;
  try {
    // Di server sendiri (di balik Caddy) req.url berisi alamat internal (0.0.0.0:3000); yang benar ada di header Host.
    // Tanpa header Host, pakai alamat dari URL. Membandingkan req.url saja membuat pengalihan berputar tanpa henti.
    const want = new URL(base);
    const host = hostHeader?.split(",")[0].trim().toLowerCase();
    const same = host ? host === want.host : new URL(reqUrl).origin === want.origin;
    return same ? null : `${base}/api/auth/login`;
  } catch { return null; }
}

export function isSecure(req: Request): boolean {
  return appUrl(req).startsWith("https://");
}

export async function createSession(s: Session): Promise<string> {
  return new SignJWT({ name: s.name, picture: s.picture })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(s.email)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_HOURS}h`)
    .sign(secretKey());
}

/** Kembalikan sesi bila cookie sah, belum kedaluwarsa, dan email masih di allowlist. */
export async function readSession(token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (!isAllowed(payload.sub)) return null;
    return {
      email: payload.sub!,
      name: typeof payload.name === "string" ? payload.name : payload.sub!,
      picture: typeof payload.picture === "string" ? payload.picture : undefined,
    };
  } catch {
    return null;
  }
}

/* ---------- Google OAuth ---------- */

const GOOGLE_AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";
const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

function clientId(): string {
  const id = process.env.GOOGLE_CLIENT_ID;
  if (!id) throw new Error("GOOGLE_CLIENT_ID belum diisi.");
  return id;
}

function b64url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64url");
}

export function randomToken(): string {
  return b64url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function pkceChallenge(verifier: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return b64url(new Uint8Array(hash));
}

export function googleAuthUrl(opts: { redirectUri: string; state: string; nonce: string; challenge: string }) {
  const url = new URL(GOOGLE_AUTH);
  url.search = new URLSearchParams({
    client_id: clientId(),
    redirect_uri: opts.redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state: opts.state,
    nonce: opts.nonce,
    code_challenge: opts.challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return url.toString();
}

/** Tukar kode dengan id_token, verifikasi tanda tangannya, kembalikan profil. */
export async function exchangeCode(opts: {
  code: string;
  redirectUri: string;
  verifier: string;
  nonce: string;
}): Promise<{ email: string; emailVerified: boolean; name: string; picture?: string }> {
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  if (!secret) throw new Error("GOOGLE_CLIENT_SECRET belum diisi.");

  const res = await fetch(GOOGLE_TOKEN, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: opts.code,
      client_id: clientId(),
      client_secret: secret,
      redirect_uri: opts.redirectUri,
      grant_type: "authorization_code",
      code_verifier: opts.verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await res.json()) as { id_token?: string; error?: string };
  if (!res.ok || !body.id_token) throw new Error(`Google menolak kode login (${body.error ?? res.status}).`);

  const { payload } = await jwtVerify(body.id_token, googleKeys, {
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: clientId(),
  });
  if (payload.nonce !== opts.nonce) throw new Error("Nonce tidak cocok.");

  return {
    email: String(payload.email ?? "").toLowerCase(),
    emailVerified: payload.email_verified === true,
    name: typeof payload.name === "string" ? payload.name : String(payload.email ?? ""),
    picture: typeof payload.picture === "string" ? payload.picture : undefined,
  };
}

/**
 * Email pengguna untuk rute API: diverifikasi ulang dari cookie sesi (JWT), bukan dipercaya dari header.
 * Header x-aqta-user hanya untuk server component; rute yang mengubah data atau memakai kuota memakai ini.
 */
export async function sessionUser(req: Request): Promise<string | null> {
  const m = /(?:^|;\s*)aqta_session=([^;]+)/.exec(req.headers.get("cookie") ?? "");
  const s = await readSession(m ? decodeURIComponent(m[1]) : undefined);
  return s?.email ?? null;
}
