import { sessionUser } from "@/server/auth";
import { NextResponse } from "next/server";
import { ECO_COOKIE, ECO_MAX_AGE, ECO_META, isEcosystem } from "@/lib/ecosystem";
import { appUrl, isSecure } from "@/server/auth";
import { setPrefs } from "@/server/userStore";

/** Pilih ekosistem: simpan di cookie (cepat) dan di penyimpanan akun (terbawa ke perangkat lain), lalu arahkan ke berandanya. */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const to = form?.get("to");
  if (!isEcosystem(to)) return NextResponse.redirect(`${appUrl(req)}/ecosystem`, 303);

  const who = await sessionUser(req);
  if (who) await setPrefs(who, { lastEco: to }).catch(() => undefined);

  const res = NextResponse.redirect(`${appUrl(req)}${ECO_META[to].home}`, 303);
  res.cookies.set(ECO_COOKIE, to, { httpOnly: true, secure: isSecure(req), sameSite: "lax", path: "/", maxAge: ECO_MAX_AGE });
  return res;
}
