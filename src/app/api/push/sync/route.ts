import { sessionUser } from "@/server/auth";
import { cleanAlerts, cleanPrefs, isPushEndpoint, removeSub, upsertSub, vapidReady } from "@/server/push";

export const dynamic = "force-dynamic";

function validSub(s: unknown): s is { endpoint: string; keys: { p256dh: string; auth: string } } {
  const o = s as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  return !!o && typeof o.endpoint === "string" && isPushEndpoint(o.endpoint) && typeof o.keys?.p256dh === "string" && typeof o.keys?.auth === "string";
}

export async function POST(req: Request) {
  if (!vapidReady()) return Response.json({ error: "Notifikasi latar belakang belum diaktifkan di server." }, { status: 503 });
  const b = (await req.json().catch(() => null)) as { subscription?: unknown; prefs?: unknown; alerts?: unknown } | null;
  if (!b || !validSub(b.subscription)) return Response.json({ error: "Langganan tidak valid." }, { status: 400 });
  const who = await sessionUser(req);
  try { await upsertSub(b.subscription, cleanPrefs(b.prefs), cleanAlerts(b.alerts), who ?? undefined); }
  catch (e) { return Response.json({ error: e instanceof Error ? e.message : "gagal" }, { status: 429 }); }
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  const b = (await req.json().catch(() => null)) as { endpoint?: unknown } | null;
  if (typeof b?.endpoint === "string") await removeSub(b.endpoint);
  return Response.json({ ok: true });
}
