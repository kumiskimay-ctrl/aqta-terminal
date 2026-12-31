import { NextResponse } from "next/server";
import { readyPanel } from "@/server/factorData";
import { loadBarang } from "@/server/barangData";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const r = await readyPanel(Date.now() + 40_000);
  if (r.status === "error") return NextResponse.json(r);
  if (r.status !== "ready") return NextResponse.json({ status: "building", progress: r.progress });
  const out = await loadBarang(r.px);
  return NextResponse.json({ status: "ready", ...out.value });
}
