import { cached, failure, getJson } from "@/server/cache";

/**
 * Fundamental protokol ala Token Terminal: fees & revenue (24j/7h/30h/tahunan), market cap, TVL,
 * rasio P/F dan P/S (market cap / revenue disetahunkan). Sumber: DefiLlama. Cache 15 menit.
 */
export const dynamic = "force-dynamic";

const SLIM = "excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true";

interface Overview {
  protocols: { name: string; slug?: string; defillamaId?: string; category?: string; logo?: string; total24h?: number | null; total7d?: number | null; total30d?: number | null; change_1d?: number | null; change_7d?: number | null; parentProtocol?: string }[];
}

export interface FundRow {
  name: string;
  slug: string;
  logo: string | null;
  category: string;
  tvl: number | null;
  mcap: number | null;
  fees24h: number | null;
  fees30d: number | null;
  rev24h: number | null;
  rev30d: number | null;
  feesAnn: number | null;
  revAnn: number | null;
  pf: number | null;
  ps: number | null;
  feesCh7d: number | null;
}
export interface FundData {
  at: number;
  stale: boolean;
  rows: FundRow[];
}

export async function GET() {
  try {
    const { value, at, stale } = await cached("defi:fund", 900_000, async () => {
      const [fees, rev, protocols, lite] = await Promise.all([
        getJson<Overview>(`https://api.llama.fi/overview/fees?${SLIM}`),
        getJson<Overview>(`https://api.llama.fi/overview/fees?${SLIM}&dataType=dailyRevenue`),
        getJson<{ name: string; slug: string; mcap: number | null; tvl: number | null; logo: string; category: string }[]>("https://api.llama.fi/protocols"),
        getJson<{ parentProtocols: { id: string; name: string; logo?: string; mcap?: number | null }[] }>("https://api.llama.fi/lite/protocols2").catch(() => ({ parentProtocols: [] })),
      ]);
      const pByName = new Map(protocols.map((p) => [p.name.toLowerCase(), p]));
      const parents = new Map(lite.parentProtocols.map((p) => [p.id, p]));
      const revBy = new Map(rev.protocols.map((p) => [p.name, p]));
      // Gabungkan versi protokol (Aave V2/V3, Uniswap V2/V3/V4, ...) ke level proyek seperti Token Terminal,
      // supaya market cap token induk bisa dipakai untuk P/F dan P/S.
      type Acc = { name: string; slug: string; logo: string | null; category: string; tvl: number; hasTvl: boolean; mcap: number | null; f24: number; f30: number; r24: number; r30: number; hasRev: boolean; f7: number; f7prev: number };
      const groups = new Map<string, Acc>();
      for (const f of fees.protocols) {
        const p = pByName.get(f.name.toLowerCase());
        const r = revBy.get(f.name);
        const parent = f.parentProtocol ? parents.get(f.parentProtocol) : undefined;
        const key = parent ? parent.id : `p:${f.name}`;
        const g =
          groups.get(key) ??
          ({
            name: parent?.name ?? f.name,
            slug: parent ? parent.id.replace("parent#", "") : (p?.slug ?? f.slug ?? f.name.toLowerCase().replace(/\s+/g, "-")),
            logo: parent?.logo ?? p?.logo ?? f.logo ?? null,
            category: f.category ?? p?.category ?? "–",
            tvl: 0,
            hasTvl: false,
            mcap: parent?.mcap ?? p?.mcap ?? null,
            f24: 0,
            f30: 0,
            r24: 0,
            r30: 0,
            hasRev: false,
            f7: 0,
            f7prev: 0,
          } satisfies Acc);
        if (p?.tvl) {
          g.tvl += p.tvl;
          g.hasTvl = true;
        }
        g.f24 += f.total24h ?? 0;
        g.f30 += f.total30d ?? 0;
        if (r) {
          g.r24 += r.total24h ?? 0;
          g.r30 += r.total30d ?? 0;
          g.hasRev = true;
        }
        if (f.total7d && f.change_7d != null && f.change_7d > -100) {
          g.f7 += f.total7d;
          g.f7prev += f.total7d / (1 + f.change_7d / 100);
        }
        groups.set(key, g);
      }
      const rows: FundRow[] = [...groups.values()]
        .filter((g) => g.f30 > 50_000)
        .map((g) => {
          const feesAnn = (g.f30 / 30) * 365;
          const revAnn = g.hasRev ? (g.r30 / 30) * 365 : null;
          return {
            name: g.name,
            slug: g.slug,
            logo: g.logo,
            category: g.category,
            tvl: g.hasTvl ? g.tvl : null,
            mcap: g.mcap,
            fees24h: g.f24,
            fees30d: g.f30,
            rev24h: g.hasRev ? g.r24 : null,
            rev30d: g.hasRev ? g.r30 : null,
            feesAnn,
            revAnn,
            pf: g.mcap && feesAnn ? g.mcap / feesAnn : null,
            ps: g.mcap && revAnn && revAnn > 0 ? g.mcap / revAnn : null,
            feesCh7d: g.f7prev > 0 ? (g.f7 / g.f7prev - 1) * 100 : null,
          };
        })
        .sort((a, b) => (b.fees30d ?? 0) - (a.fees30d ?? 0))
        .slice(0, 400);
      return { rows };
    });
    return Response.json({ rows: value.rows, at, stale } satisfies FundData);
  } catch (error) {
    return failure(error);
  }
}
