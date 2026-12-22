import { IDX_STOCKS } from "@/data/idx";
import { unpackDay } from "@/lib/stocks/flowAuto";
import { loadFlowDays } from "./flowDaily";
import { loadGroup, type Link } from "./idxGroups";
import { loadIdxIngest } from "./idxIngest";
import { loadOwners } from "./idxOwners";
import { stockNews } from "./stockNews";

/** Semua sumber data tersambung untuk satu emiten: pemilik (KSEI), grup usaha (IDX), arus asing, dan keterbukaan informasi. */
export interface Linked {
  code: string;
  owners: { date: string; holders: { i: string; s: "L" | "A" | ""; d: string; pct: number | null; sh: number; delta: number | null }[]; totalPct: number; foreignPct: number } | null;
  group: { anak: number; majority: number; listedChildren: Link[]; parents: Link[]; top: { n: string; p: number | null; b: string }[] } | null;
  flow: { days: { date: string; net: number }[]; net5: number; net10: number } | null;
  disclosures: { title: string; link: string; at: number }[];
  brokerDate: string | null;
}

export async function loadLinked(code: string): Promise<Linked> {
  const [own, grp, days, ing, news] = await Promise.all([
    loadOwners().catch(() => null),
    loadGroup(code).catch(() => null),
    loadFlowDays(10).catch(() => []),
    loadIdxIngest().catch(() => null),
    Promise.race([stockNews(new Set(IDX_STOCKS.map(([c]) => c))), new Promise<null>((r) => setTimeout(() => r(null), 8000))]).catch(() => null),
  ]);

  const rows = (own?.rows ?? []).filter((r) => r.c === code).sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0));
  const owners: Linked["owners"] = own && rows.length ? {
    date: own.date,
    holders: rows.map((r) => ({ i: r.i, s: r.s, d: r.d, pct: r.pct, sh: r.sh, delta: r.psh == null ? null : r.sh - r.psh })),
    totalPct: rows.reduce((a, r) => a + (r.pct ?? 0), 0),
    foreignPct: rows.filter((r) => r.s === "A").reduce((a, r) => a + (r.pct ?? 0), 0),
  } : null;

  const g = grp?.group;
  const group: Linked["group"] = g ? {
    anak: g.anak.length,
    majority: g.anak.filter((a) => (a.p ?? 0) > 50).length,
    listedChildren: grp!.listedChildren,
    parents: grp!.parents,
    top: [...g.anak].sort((a, b) => (b.p ?? 0) - (a.p ?? 0)).slice(0, 5).map((a) => ({ n: a.n, p: a.p, b: a.b })),
  } : null;

  const series = days.map((d) => {
    const r = unpackDay(d).rows.find((x) => x.code === code);
    return r ? { date: d.date, net: r.fBuy - r.fSell } : null;
  }).filter((x): x is { date: string; net: number } => !!x);
  const flow: Linked["flow"] = series.length ? { days: series.slice(-10), net5: series.slice(-5).reduce((a, x) => a + x.net, 0), net10: series.reduce((a, x) => a + x.net, 0) } : null;

  const disclosures = (news?.items ?? []).filter((i) => i.kind === "idx" && i.code === code).slice(0, 5).map((i) => ({ title: i.title, link: i.link, at: i.at }));
  return { code, owners, group, flow, disclosures, brokerDate: ing?.date ?? null };
}
