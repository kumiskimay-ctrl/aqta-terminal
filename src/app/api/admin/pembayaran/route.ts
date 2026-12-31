import { NextResponse } from "next/server";
import { sessionUser } from "@/server/auth";
import { isAdmin } from "@/server/users";
import { lastNotification, openInvoices, settle } from "@/server/qris";

export const dynamic = "force-dynamic";
const deny = () => NextResponse.json({ error: "Khusus admin." }, { status: 403 });

export async function GET(req: Request) {
  if (!isAdmin(await sessionUser(req))) return deny();
  return NextResponse.json({ invoices: await openInvoices(), last: await lastNotification() });
}

export async function POST(req: Request) {
  if (!isAdmin(await sessionUser(req))) return deny();
  const b = (await req.json().catch(() => null)) as { id?: unknown; action?: unknown } | null;
  if (typeof b?.id !== "string" || (b.action !== "paid" && b.action !== "rejected")) return NextResponse.json({ error: "Isi tidak valid." }, { status: 400 });
  return NextResponse.json({ ok: await settle(b.id, b.action) });
}
