import { WINRATE_KEY } from "@/server/frozenKeys";
import { sectorRotation } from "@/lib/stocks/brokerFlow";
import { eagleEye, type EyeInput } from "@/lib/stocks/eagleEye";
import { buildPanel } from "@/lib/stocks/factorLab";
import { unpackDay } from "@/lib/stocks/flowAuto";
import { scanSignals, type FlowRow } from "@/lib/stocks/flowSignals";
import { insiderFlow } from "@/lib/stocks/insiderFlow";
import { runWinRateLab, type SetupResult } from "@/lib/stocks/winRateLab";
import { cached } from "./cache";
import { readyPanel } from "./factorData";
import { loadFlowDays } from "./flowDaily";
import { loadIdx } from "./idxData";
import { loadOwners } from "./idxOwners";
import { rGet, rSet } from "./redis";
import { loadBoard } from "./verdictData";

/** Eagle Eye: gabungkan semua alat untuk semua saham. Dihitung sekali, dibagi ke semua pengguna (cache 10 menit). */
export function loadEagle() {
  return cached("eagle:eye", 10 * 60_000, async () => {
    const [board, idx, own, days, compRaw] = await Promise.all([loadBoard().then((b) => b.value), loadIdx(), loadOwners().catch(() => null), loadFlowDays().catch(() => []), rGet("aqta:quant:result:v2").catch(() => null)]);
    const panel = await readyPanel(Date.now() + 30_000).catch(() => null);
    const price = new Map(idx.value.filter((x) => x.price != null).map((x) => [x.code, x.price as number]));
    const ins = own ? insiderFlow(own.rows, price) : null; const insBy = new Map((ins?.byStock ?? []).map((s) => [s.code, s]));
    let comp: { picks: { code: string }[]; verdict: { label: string } } | null = null; try { comp = compRaw ? JSON.parse(compRaw) : null; } catch { /* abaikan */ }
    const fd = days.map(unpackDay).sort((a, b) => a.date.localeCompare(b.date)); const fm = new Map<string, FlowRow[]>(); const f10 = new Map<string, { n: number; v: number }>();
    for (const d of fd) for (const x of d.rows) { const a = fm.get(x.code) ?? fm.set(x.code, []).get(x.code)!; a.push({ date: d.date, close: x.close, volume: x.volume, value: x.value, freq: x.freq, fBuy: x.fBuy, fSell: x.fSell }); }
    for (const [c, a] of fm) { const l = a.slice(-10); const v = l.reduce((s, r) => s + r.volume, 0); if (l.length >= 5 && v > 0) f10.set(c, { n: l.reduce((s, r) => s + r.fBuy - r.fSell, 0), v }); }
    let pattern = new Map<string, "Akumulasi" | "Distribusi" | "Netral">(); let quad = new Map<string, "Leading" | "Improving" | "Weakening" | "Lagging">(); let wr: SetupResult[] = [];
    let rot: ReturnType<typeof sectorRotation> = [];
    if (panel && panel.status === "ready") {
      pattern = new Map(scanSignals(panel.px, fm).map((s) => [s.code, s.label]));
      rot = sectorRotation(panel.px); quad = new Map(rot.map((r) => [r.sector, r.quadrant]));
      const hit = await rGet(WINRATE_KEY).catch(() => null);
      if (hit) { try { wr = (JSON.parse(hit) as { results: SetupResult[] }).results; } catch { /* hitung ulang */ } }
      if (!wr.length) { const out = runWinRateLab(buildPanel(panel.px)); wr = out.results; await rSet(WINRATE_KEY, JSON.stringify(out)); }
    }
    const inputs: EyeInput[] = board.rows.map((b) => {
      const s = insBy.get(b.code); const f = f10.get(b.code); const rank = comp ? comp.picks.findIndex((p) => p.code === b.code) : -1;
      return { code: b.code, name: b.name, sector: b.sector, value: b.value, verdict: { stance: b.stance, score: b.score, coverage: b.coverage }, composite: comp ? { rank: rank >= 0 ? rank + 1 : null, verdict: comp.verdict.label } : null, insider: s && s.netValue !== 0 ? { net: s.netValue, cluster: s.cluster } : null, pattern: pattern.get(b.code) ?? null, foreignPct: f ? f.n / f.v : null, sectorQuad: b.sector ? quad.get(b.sector) ?? null : null, setups: wr.filter((r) => r.triggersNow.includes(b.code)).map((r) => ({ name: r.name, verdict: r.verdict })) };
    });
    const out = eagleEye(inputs, { compositeVerdict: comp?.verdict.label ?? null, setupVerdicts: wr.map((r) => ({ name: r.name, verdict: r.verdict })), sectors: rot, insiderHeadline: ins?.conclusion.headline ?? null });
    return { ...out, rows: undefined, at: Date.now(), partial: !panel || panel.status !== "ready", leadingSectors: rot.filter((r) => r.quadrant === "Leading").map((r) => r.sector) };
  });
}
