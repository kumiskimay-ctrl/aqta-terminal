import { NextResponse } from "next/server";
import { loadCompositeState } from "@/server/factorData";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  return NextResponse.json(await loadCompositeState(Date.now() + 40_000));
}
