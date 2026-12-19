import type { NextRequest } from "next/server";
import { failure } from "@/server/cache";
import { loadCalendar } from "@/server/calendar";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Kalender ekonomi (jadwal rilis, konsensus, aktual) dengan filter negara dan tingkat kepentingan. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const countries = (q.get("countries") ?? "").toUpperCase().split(",").filter((c) => /^[A-Z]{2}$/.test(c));
  const imp = (q.get("imp") ?? "0,1").split(",").map(Number).filter((n) => n === -1 || n === 0 || n === 1);
  try {
    const d = await loadCalendar();
    const events = d.events.filter((e) => (!countries.length || countries.includes(e.country)) && (!imp.length || imp.includes(e.importance)));
    return Response.json({ at: d.at, stale: d.stale, from: d.from, to: d.to, events });
  } catch (e) {
    return failure(e);
  }
}
