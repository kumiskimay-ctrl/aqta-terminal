import { NextResponse } from "next/server";
import { sinceClose } from "@/lib/stocks/sessionTtl";
import { insiderFlow } from "@/lib/stocks/insiderFlow";
import { cached } from "@/server/cache";
import { loadIdx } from "@/server/idxData";
import { loadOwners, ownerArchiveDates } from "@/server/idxOwners";
import { loadBoard } from "@/server/verdictData";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const r = await cached("insider:flow", sinceClose(), async () => {
    const [own, idx, dates, board] = await Promise.all([loadOwners().catch(() => null), loadIdx(), ownerArchiveDates().catch(() => [] as string[]), loadBoard().then((b) => b.value).catch(() => null)]);
    if (!own) return { empty: true as const };
    const price = new Map(idx.value.filter((x) => x.price != null).map((x) => [x.code, x.price as number])); const name = new Map(idx.value.map((x) => [x.code, x.name]));
    const out = insiderFlow(own.rows, price);
    const stance = new Map((board?.rows ?? []).map((x) => [x.code, { stance: x.stance, score: x.score }]));
    return { empty: false as const, date: own.date, archiveDates: dates.length, ...out, names: Object.fromEntries([...new Set(out.events.map((e) => e.code))].map((c) => [c, name.get(c) ?? ""])), stance: Object.fromEntries([...stance].filter(([c]) => out.byStock.some((s) => s.code === c))) };
  });
  return NextResponse.json({ ...r.value, stale: r.stale });
}
