import { WINRATE_KEY } from "@/server/frozenKeys";
import { NextResponse } from "next/server";
import { buildPanel } from "@/lib/stocks/factorLab";
import { liveSignals, runWinRateLab } from "@/lib/stocks/winRateLab";
import { readyPanel } from "@/server/factorData";
import { rGet, rSet } from "@/server/redis";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const hit = await rGet(WINRATE_KEY);
  if (hit) {
    try {
      const frozen = JSON.parse(hit) as ReturnType<typeof runWinRateLab> & { at?: number };
      // Backtest sejarah dibekukan; hanya sinyal hari ini yang disegarkan dari panel harga bila sudah siap.
      const p = await readyPanel(Date.now() + 3_000).catch(() => null);
      if (p && p.status === "ready") { const sig = liveSignals(buildPanel(p.px)); frozen.results = frozen.results.map((x) => ({ ...x, triggersNow: sig[x.id] ?? x.triggersNow })); }
      return NextResponse.json({ status: "ready", ...frozen });
    } catch { /* hitung ulang */ }
  }
  const r = await readyPanel(Date.now() + 40_000);
  if (r.status === "error") return NextResponse.json(r);
  if (r.status !== "ready") return NextResponse.json({ status: "building", progress: r.progress });
  const out = { ...runWinRateLab(buildPanel(r.px)), at: Date.now() };
  await rSet(WINRATE_KEY, JSON.stringify(out));
  return NextResponse.json({ status: "ready", ...out });
}
