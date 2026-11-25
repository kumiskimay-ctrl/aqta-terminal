import { NextResponse } from "next/server";
import { SESSION_COOKIE, appUrl } from "@/server/auth";

/** POST agar tautan atau gambar dari situs lain tidak bisa mengeluarkan pengguna diam-diam. */
export async function POST(req: Request) {
  const res = NextResponse.redirect(`${appUrl(req)}/login`, 303);
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
