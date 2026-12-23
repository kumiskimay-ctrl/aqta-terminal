import { NextResponse } from "next/server";
import { isAdmin, listProfiles, setBlocked } from "@/server/users";
import { grantDays, paidUntil } from "@/server/billing";

export const dynamic = "force-dynamic";

/** Hanya admin (ADMIN_EMAILS). Email berasal dari header proxy yang tidak bisa dipalsukan klien. */
const who = (req: Request) => {
  const raw = req.headers.get("x-aqta-user");
  return raw ? decodeURIComponent(raw) : null;
};

export async function GET(req: Request) {
  if (!isAdmin(who(req))) return NextResponse.json({ error: "Khusus admin." }, { status: 403 });
  const users = await listProfiles();
  return NextResponse.json({ users: await Promise.all(users.map(async (u) => ({ ...u, paidUntil: await paidUntil(u.email) }))) });
}

export async function POST(req: Request) {
  const me = who(req);
  if (!isAdmin(me)) return NextResponse.json({ error: "Khusus admin." }, { status: 403 });
  const b = (await req.json().catch(() => null)) as { email?: unknown; blocked?: unknown; addDays?: unknown } | null;
  const valid = !!b && typeof b.email === "string" && /^[^@\s]+@[^@\s]+$/.test(b.email);
  // Aktivasi manual, mis. pelanggan transfer langsung.
  if (valid && Number.isInteger(b!.addDays) && (b!.addDays as number) > 0 && (b!.addDays as number) <= 366) {
    return NextResponse.json({ ok: true, paidUntil: await grantDays(b!.email as string, b!.addDays as number) });
  }
  if (!b || typeof b.email !== "string" || !valid || typeof b.blocked !== "boolean") return NextResponse.json({ error: "Isi tidak valid." }, { status: 400 });
  if (b.blocked && b.email.toLowerCase() === me!.toLowerCase()) return NextResponse.json({ error: "Tidak bisa menangguhkan akun sendiri." }, { status: 400 });
  await setBlocked(b.email, b.blocked);
  return NextResponse.json({ ok: true });
}
