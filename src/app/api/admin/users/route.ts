import { NextResponse } from "next/server";
import { isAdmin, listProfiles, setBlocked } from "@/server/users";

export const dynamic = "force-dynamic";

/** Hanya admin (ADMIN_EMAILS). Email berasal dari header proxy yang tidak bisa dipalsukan klien. */
const who = (req: Request) => {
  const raw = req.headers.get("x-aqta-user");
  return raw ? decodeURIComponent(raw) : null;
};

export async function GET(req: Request) {
  if (!isAdmin(who(req))) return NextResponse.json({ error: "Khusus admin." }, { status: 403 });
  return NextResponse.json({ users: await listProfiles() });
}

export async function POST(req: Request) {
  const me = who(req);
  if (!isAdmin(me)) return NextResponse.json({ error: "Khusus admin." }, { status: 403 });
  const b = (await req.json().catch(() => null)) as { email?: unknown; blocked?: unknown } | null;
  if (!b || typeof b.email !== "string" || !/^[^@\s]+@[^@\s]+$/.test(b.email) || typeof b.blocked !== "boolean") return NextResponse.json({ error: "Isi tidak valid." }, { status: 400 });
  if (b.blocked && b.email.toLowerCase() === me!.toLowerCase()) return NextResponse.json({ error: "Tidak bisa menangguhkan akun sendiri." }, { status: 400 });
  await setBlocked(b.email, b.blocked);
  return NextResponse.json({ ok: true });
}
