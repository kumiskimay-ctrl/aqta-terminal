import { NextResponse } from "next/server";
import { loadFactorState, loadRunHistory } from "@/server/factorData";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const state = await loadFactorState({ deadline: Date.now() + 40_000 });
  const history = state.status === "ready" ? await loadRunHistory().catch(() => ({})) : {};
  return NextResponse.json({ ...state, history });
}
