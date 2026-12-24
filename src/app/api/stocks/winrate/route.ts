import { NextResponse } from "next/server";
import { buildPanel } from "@/lib/stocks/factorLab";
import { runWinRateLab } from "@/lib/stocks/winRateLab";
import { readyPanel } from "@/server/factorData";
import { rGet, rSetEx } from "@/server/redis";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const hit = await rGet("aqta:winrate:v2");
  if (hit) { try { return NextResponse.json({ status: "ready", ...JSON.parse(hit) }); } catch { /* hitung ulang */ } }
  const r = await readyPanel(Date.now() + 40_000);
  if (r.status === "error") return NextResponse.json(r);
  if (r.status !== "ready") return NextResponse.json({ status: "building", progress: r.progress });
  const out = runWinRateLab(buildPanel(r.px));
  await rSetEx("aqta:winrate:v2", JSON.stringify(out), 30 * 24 * 3600);
  return NextResponse.json({ status: "ready", ...out });
}
