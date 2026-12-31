import { NextResponse } from "next/server";
import { sinceClose } from "@/lib/stocks/sessionTtl";
import { cached } from "@/server/cache";
import { readyPanel } from "@/server/factorData";
import { loadFlowDays } from "@/server/flowDaily";
import { unpackDay } from "@/lib/stocks/flowAuto";
import { scanSignals, type FlowRow } from "@/lib/stocks/flowSignals";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const r = await readyPanel(Date.now() + 40_000);
  if (r.status === "error") return NextResponse.json(r);
  if (r.status !== "ready") return NextResponse.json({ status: "building", progress: r.progress });
  const out = await cached("signals", sinceClose(), async () => {
    const days = (await loadFlowDays()).map(unpackDay).sort((a, b) => a.date.localeCompare(b.date));
    const m = new Map<string, FlowRow[]>();
    for (const d of days) for (const x of d.rows) { const a = m.get(x.code) ?? []; a.push({ date: d.date, close: x.close, volume: x.volume, value: x.value, freq: x.freq, fBuy: x.fBuy, fSell: x.fSell }); m.set(x.code, a); }
    return { rows: scanSignals(r.px, m), flowDays: days.length, asOf: Date.now() };
  });
  return NextResponse.json({ status: "ready", ...out.value, stale: out.stale });
}
