import { NextResponse } from "next/server";
import { ECO_COOKIE, ECO_MAX_AGE } from "@/lib/ecosystem";
import { getPrefs } from "@/server/userStore";
import { isBlocked, limited, recordLogin } from "@/server/users";
import { SESSION_COOKIE, SESSION_MAX_AGE, appUrl, createSession, isAllowed, isSecure } from "@/server/auth";
import { checkPassword, checkUsername, identityOf, registerAccount, verifyAccount } from "@/server/localAccounts";

/** Daftar dan masuk dengan ID + kata sandi. Satu rute, aksi dipilih lewat body: { action: "daftar" | "masuk", username, password }. */
const json = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  // Hanya dari halaman kita sendiri: tolak POST lintas situs.
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(appUrl(req)).origin && origin !== new URL(req.url).origin) return json("Permintaan ditolak.", 403);

  const body = (await req.json().catch(() => null)) as { action?: string; username?: unknown; password?: unknown } | null;
  if (!body) return json("Permintaan tidak valid.", 400);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

  const u = checkUsername(body.username);
  const password = typeof body.password === "string" ? body.password : "";

  if (body.action === "daftar") {
    if (await limited("akun-daftar", ip, 5, 3600)) return json("Terlalu banyak pendaftaran dari jaringan ini. Coba lagi nanti.", 429);
    if (!u.ok) return json(u.error, 400);
    const pwErr = checkPassword(password, u.username);
    if (pwErr) return json(pwErr, 400);
    if (!isAllowed(identityOf(u.username))) return json("Pendaftaran akun situs belum dibuka. Silakan masuk dengan Google.", 403);
    let r: "ok" | "taken";
    try { r = await registerAccount(u.username, password); } catch (e) { console.error("[akun] gagal mendaftar:", e); return json("Layanan sedang sibuk. Coba lagi sebentar.", 503); }
    if (r === "taken") return json("ID ini sudah dipakai. Pilih ID lain.", 409);
  } else if (body.action === "masuk") {
    // Pembatas dua lapis: per jaringan dan per ID, supaya satu akun tidak bisa ditebak-tebak dari banyak tempat.
    if (!u.ok || !password || password.length > 100) return json("ID atau kata sandi salah.", 401);
    if ((await limited("akun-masuk-ip", ip, 30, 900)) || (await limited("akun-masuk-id", u.username, 10, 900))) return json("Terlalu banyak percobaan. Coba lagi beberapa menit lagi.", 429);
    let ok = false;
    try { ok = await verifyAccount(u.username, password); } catch (e) { console.error("[akun] gagal memeriksa akun:", e); return json("Layanan sedang sibuk. Coba lagi sebentar.", 503); }
    if (!ok) return json("ID atau kata sandi salah.", 401);
  } else {
    return json("Permintaan tidak valid.", 400);
  }

  if (!u.ok) return json("Permintaan tidak valid.", 400);
  const email = identityOf(u.username);
  if (!isAllowed(email)) return json("Akun ini belum diizinkan masuk.", 403);
  if (await isBlocked(email)) return json("Akun ini ditangguhkan. Hubungi pemilik terminal.", 403);
  await recordLogin({ email, name: u.username }).catch((e) => console.error("[akun] gagal mencatat profil:", e));

  const res = NextResponse.json({ ok: true, to: "/" });
  const last = await getPrefs(email).then((p) => p.lastEco).catch(() => null);
  if (last) res.cookies.set(ECO_COOKIE, last, { httpOnly: true, secure: isSecure(req), sameSite: "lax", path: "/", maxAge: ECO_MAX_AGE });
  res.cookies.set(SESSION_COOKIE, await createSession({ email, name: u.username }), { httpOnly: true, secure: isSecure(req), sameSite: "lax", path: "/", maxAge: SESSION_MAX_AGE });
  return res;
}
