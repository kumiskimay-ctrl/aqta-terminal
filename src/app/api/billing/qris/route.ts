import { NextResponse } from "next/server";
import { sessionUser } from "@/server/auth";
import { findPlan } from "@/server/billing";
import { createInvoice, qrisOn } from "@/server/qris";
import { limited } from "@/server/users";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const back = (q: string) => new NextResponse(null, { status: 303, headers: { location: `/langganan?${q}` } });
  const email = await sessionUser(req);
  if (!email) return NextResponse.json({ error: "Login dulu." }, { status: 401 });
  if (!qrisOn()) return back("error=belum");
  const plan = findPlan((await req.formData().catch(() => null))?.get("plan"));
  if (!plan) return back("error=paket");
  if (await limited("qris", email, 10, 600)) return back("error=limit");
  try {
    return back(`inv=${(await createInvoice(email, plan)).id}`);
  } catch {
    return back("error=gagal");
  }
}
