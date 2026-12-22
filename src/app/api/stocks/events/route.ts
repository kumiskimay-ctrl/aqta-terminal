import { NextResponse } from "next/server";
import { buildPanel } from "@/lib/stocks/factorLab";
import { runEventStudy } from "@/lib/stocks/eventStudy";
import { archiveEvents, EVENT_CACHE, EVENT_TTL, readyPanel } from "@/server/factorData";
import { rGet, rSetEx } from "@/server/redis";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const cached = await rGet(EVENT_CACHE);
  if (cached) { try { return NextResponse.json({ status: "ready", ...JSON.parse(cached) }); } catch { /* hitung ulang */ } }
  const r = await readyPanel(Date.now() + 35_000);
  if (r.status !== "ready") return NextResponse.json(r);
  const P = buildPanel(r.px);
  const events = runEventStudy(P);
  const body = { asOf: Date.now(), dataVersion: `${P.codes.length}:${P.dates[P.dates.length - 1]}:${P.dates.length}`, universe: { n: P.codes.length, from: P.dates[0], to: P.dates[P.dates.length - 1] }, events, tests: events.length * events[0].stats.length };
  await archiveEvents(body.dataVersion, body);
  await rSetEx(EVENT_CACHE, JSON.stringify(body), EVENT_TTL);
  return NextResponse.json({ status: "ready", ...body });
}
