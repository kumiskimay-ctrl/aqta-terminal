import { NextResponse } from "next/server";
import { logAndSanitize } from "@/lib/apiError";
import { sinceClose } from "@/lib/stocks/sessionTtl";
import { unpackDay } from "@/lib/stocks/flowAuto";
import { flowChain, type Dot } from "@/lib/stocks/flowChain";
import { insiderFlow } from "@/lib/stocks/insiderFlow";
import { cached } from "@/server/cache";
import { loadFlowDays, TARGET_DAYS } from "@/server/flowDaily";
import { loadIdx } from "@/server/idxData";
import { loadOwners } from "@/server/idxOwners";
import { loadBoard } from "@/server/verdictData";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Aliran dana ala on-chain + sambungan titik ke KSEI, Penilaian, dan sektor. Dihitung sekali, dibagi ke semua pengguna. */
export async function GET() {
  try {
    const r = await cached("aliran:v2", sinceClose(), async () => {
      const [days, own, idx, board] = await Promise.all([loadFlowDays(TARGET_DAYS), loadOwners().catch(() => null), loadIdx(), loadBoard().then((b) => b.value).catch(() => null)]);
      const out = flowChain(days.map(unpackDay), TARGET_DAYS);
      const price = new Map(idx.value.filter((x) => x.price != null).map((x) => [x.code, x.price as number])), name = new Map(idx.value.map((x) => [x.code, x.name]));
      const ins = own ? new Map(insiderFlow(own.rows, price).byStock.map((s) => [s.code, s])) : new Map();
      const st = new Map((board?.rows ?? []).map((x) => [x.code, x]));
      const dots = (code: string, dir: 1 | -1): Dot[] => {
        const d: Dot[] = [], s = ins.get(code), b = st.get(code);
        if (s && s.netValue !== 0) d.push({ kind: Math.sign(s.netValue) === dir ? "selaras" : "berlawanan", text: `Pemegang >5% ${s.netValue > 0 ? "menambah" : "mengurangi"} posisi${s.cluster ? " (berkelompok)" : ""}`, source: "KSEI" });
        if (b && b.coverage >= 0.45) { const p = b.stance === "Condong positif" ? 1 : b.stance === "Condong negatif" ? -1 : 0; d.push({ kind: p === 0 ? "info" : p === dir ? "selaras" : "berlawanan", text: `Penilaian sistem: ${b.stance} (${b.score}/100)`, source: "Penilaian" }); }
        return d;
      };
      const enrich = (w: (typeof out.inflow)[number], dir: 1 | -1) => ({ ...w, name: name.get(w.code) ?? "", sector: st.get(w.code)?.sector ?? null, dots: dots(w.code, dir) });
      const sec = new Map<string, number>(); for (const w of [...out.inflow, ...out.outflow]) { const s = st.get(w.code)?.sector; if (s) sec.set(s, (sec.get(s) ?? 0) + w.net); }
      return { ...out, inflow: out.inflow.map((w) => enrich(w, 1)), outflow: out.outflow.map((w) => enrich(w, -1)), sectors: [...sec].map(([sector, net]) => ({ sector, net })).sort((a, b) => b.net - a.net) };
    });
    return NextResponse.json({ ...r.value, stale: r.stale });
  } catch (e) { return NextResponse.json({ error: logAndSanitize("stocks-aliran", e, "Aliran dana belum bisa dihitung. Coba lagi sebentar lagi.") }, { status: 502 }); }
}
