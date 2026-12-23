import { NextResponse } from "next/server";
import { appUrl } from "@/server/auth";
import { createCheckout, findPlan, paymentReady } from "@/server/billing";
import { limited } from "@/server/users";

export const dynamic = "force-dynamic";

/** Email dari header proxy (tidak bisa dipalsukan klien); harga dari env server, bukan dari klien. */
export async function POST(req: Request) {
  const raw = req.headers.get("x-aqta-user");
  if (!raw) return NextResponse.json({ error: "Silakan login lagi." }, { status: 401 });
  const email = decodeURIComponent(raw);
  const back = (code: string) => NextResponse.redirect(`${appUrl(req)}/langganan?error=${code}`, 303);
  if (!paymentReady()) return back("belum");
  if (await limited("checkout", email, 5, 600)) return back("limit");
  const plan = findPlan((await req.formData().catch(() => null))?.get("plan"));
  if (!plan) return back("paket");
  try {
    return NextResponse.redirect(await createCheckout(email, plan, `${appUrl(req)}/langganan`), 303);
  } catch (e) {
    console.error("[billing] checkout gagal:", e);
    return back("gagal");
  }
}
