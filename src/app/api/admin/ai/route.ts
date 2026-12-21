import { NextResponse } from "next/server";
import { usageToday } from "@/server/ai/engine";
import { latestClose, listDates } from "@/server/idxHistory";
import { rGet } from "@/server/redis";
import { isAdmin } from "@/server/users";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const raw = req.headers.get("x-aqta-user");
  if (!isAdmin(raw ? decodeURIComponent(raw) : null)) return NextResponse.json({ error: "Khusus admin." }, { status: 403 });
  const dates = await listDates().catch(() => []);
  const last = await latestClose().catch(() => null);
  const news = await rGet("aqta:news:latest:v1").then((r) => (r ? JSON.parse(r) : null)).catch(() => null);
  return NextResponse.json({ usage: await usageToday(), history: { snapshots: dates.length, latest: dates[0] ?? null, latestAt: last?.at ?? null, oldest: dates.at(-1) ?? null }, news });
}
