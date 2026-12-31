import { verdict, type Verdict, type VerdictInput } from "@/lib/stocks/verdict";
import { sinceClose } from "@/lib/stocks/sessionTtl";
import { unpackDay } from "@/lib/stocks/flowAuto";
import { stockSignal, type FlowRow } from "@/lib/stocks/flowSignals";
import { sectorStats } from "@/lib/stocks/market";
import { cached } from "./cache";
import { fetchPx } from "./factorData";
import { loadFlowDays } from "./flowDaily";
import { loadIdx } from "./idxData";
import { loadOwners } from "./idxOwners";
import { rGet } from "./redis";
import { loadDetail } from "./stockDetail";
import { loadQuarterly, quarterlyAnalysis } from "./quarterly";
import { loadLinked } from "./stockLinks";
import { loadLab } from "./stockQuantLab";

const empty = (code: string): VerdictInput => ({ code, price: null, sector: null, pe: null, pb: null, dy: null, secPe: null, secPb: null, dcfUpside: null, checks: null, altmanZone: null, piotroski: null, regime: null, rsi: null, pos52: null, m1: null, m3: null, rating: null, vol60: null, maxDD: null, avgValue: null, foreignNetPct: null, signal: null, ownerUp: 0, ownerDown: 0, stratBeat: null, compositeRank: null, compositeVerdict: null, support: null, resistance: null, sma200: null });

async function compositeOf(code: string): Promise<{ rank: number | null; verdict: string | null }> {
  const r = await rGet("aqta:quant:result:v2").catch(() => null); if (!r) return { rank: null, verdict: null };
  try { const j = JSON.parse(r) as { picks: { code: string }[]; verdict: { label: string } }; const i = j.picks.findIndex((p) => p.code === code); return { rank: i >= 0 ? i + 1 : null, verdict: j.verdict.label }; } catch { return { rank: null, verdict: null }; }
}

/** Penilaian mendalam satu saham. Di-cache 15 menit dan dipakai bersama semua pengguna. */
export function loadVerdict(code: string) {
  return cached(`verdict:${code}`, sinceClose(), async () => {
    const qtr = await loadQuarterly(code).catch(() => null);
    const [det, lab, lk, comp, days] = await Promise.all([loadDetail(code), loadLab(code).then((x) => x.value).catch(() => null), loadLinked(code).catch(() => null), compositeOf(code), loadFlowDays().catch(() => [])]);
    if (!det) return null;
    const row = det.row, q = det.quant, i = empty(code);
    Object.assign(i, { price: row.price, sector: row.sector, pe: row.pe, pb: row.pb, dy: row.dy, secPe: det.sectorMedian?.pe ?? null, secPb: det.sectorMedian?.pb ?? null, m1: row.m1, m3: row.m3, rating: row.rating, rsi: row.rsi, dcfUpside: det.valuation?.summary?.upsideMid ?? null });
    i.checks = det.forensics.checks; i.altmanZone = det.forensics.altman?.zone ?? null; i.piotroski = det.forensics.piotroski?.score ?? null;
    if (q) Object.assign(i, { regime: q.regime, pos52: q.pos52, vol60: q.vol60Ann, maxDD: q.maxDD, avgValue: q.avgValue20, support: q.support, resistance: q.resistance, sma200: q.sma200, rsi: q.rsi14 ?? row.rsi });
    if (row.value != null && i.avgValue == null) i.avgValue = row.value;
    const fd = days.map(unpackDay).sort((a, b) => a.date.localeCompare(b.date)); const rows = fd.flatMap((d) => d.rows.filter((x) => x.code === code).map((x) => ({ date: d.date, close: x.close, volume: x.volume, value: x.value, freq: x.freq, fBuy: x.fBuy, fSell: x.fSell } as FlowRow)));
    const last10 = rows.slice(-10); const vol10 = last10.reduce((a, r) => a + r.volume, 0);
    if (last10.length >= 5 && vol10 > 0) i.foreignNetPct = last10.reduce((a, r) => a + r.fBuy - r.fSell, 0) / vol10;
    try { const p = await fetchPx(code, row.sector); const s = stockSignal(p, rows, null); if (s) i.signal = s.label; } catch { /* sinyal opsional */ }
    const hs = lk?.owners?.holders ?? []; i.ownerUp = hs.filter((h) => (h.delta ?? 0) > 0).length; i.ownerDown = hs.filter((h) => (h.delta ?? 0) < 0).length;
    if (lab) { const bh = lab.buyHold.oos.sharpe; i.stratBeat = { beat: lab.strategies.filter((s) => s.oos.sharpe > bh && s.oos.totalReturn > 0).length, total: lab.strategies.length }; }
    const qa = qtr?.rows.length ? quarterlyAnalysis(qtr.rows) : null;
    if (qa) i.growth = { revYoY: qa.revYoY, niYoY: qa.niYoY, turnaround: qa.turnaround, streakUp: qa.streakUp, nmDelta: qa.nm != null && qa.nmPrev != null ? qa.nm - qa.nmPrev : null };
    i.compositeRank = comp.rank; i.compositeVerdict = comp.verdict;
    const insider = (lk?.owners?.holders ?? []).filter((h) => h.delta != null && h.delta !== 0).map((h) => ({ name: h.i, status: h.s, action: (h.delta ?? 0) > 0 ? "BUY" : "SELL", prevShares: h.sh - (h.delta ?? 0), curShares: h.sh, delta: h.delta ?? 0, pct: h.pct, estValue: row.price ? Math.abs(h.delta ?? 0) * row.price : null }));
    const keystats = { pe: row.pe, pb: row.pb, dy: row.dy, mcap: row.mcap, price: row.price, secPe: i.secPe, secPb: i.secPb, y1: row.y1, ytd: row.ytd };
    return { code, name: row.name, sector: row.sector, at: Date.now(), verdict: verdict(i), quarterly: qtr && qtr.rows.length ? { rows: qtr.rows, analysis: qa, source: qtr.source, at: qtr.at } : null, insider, ownersDate: lk?.owners?.date ?? null, keystats, input: i };
  });
}

export interface BoardRow { code: string; name: string; sector: string | null; price: number | null; value: number | null; stance: Verdict["stance"]; score: number; coverage: number; top: string }
/** Papan cepat untuk SEMUA saham dari data massal (screener, arus asing, KSEI). Satu hitungan dipakai semua pengguna; cache 10 menit. */
export function loadBoard() {
  return cached("verdict:board", sinceClose(), async () => {
    const [idx, days, own] = await Promise.all([loadIdx(), loadFlowDays().catch(() => []), loadOwners().catch(() => null)]);
    const st = new Map(sectorStats(idx.value).map((s) => [s.sector, s]));
    const flow = new Map<string, { net: number; vol: number }>();
    for (const d of days.map(unpackDay).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10)) for (const r of d.rows) { const a = flow.get(r.code) ?? flow.set(r.code, { net: 0, vol: 0 }).get(r.code)!; a.net += r.fBuy - r.fSell; a.vol += r.volume; }
    const ow = new Map<string, { up: number; down: number }>(); for (const r of own?.rows ?? []) { if (r.psh == null) continue; const a = ow.get(r.c) ?? ow.set(r.c, { up: 0, down: 0 }).get(r.c)!; if (r.sh > r.psh) a.up++; else if (r.sh < r.psh) a.down++; }
    const out: BoardRow[] = [];
    for (const r of idx.value) {
      if (r.price == null) continue; const s = r.sector ? st.get(r.sector) : null; const i = empty(r.code); const f = flow.get(r.code); const o = ow.get(r.code);
      Object.assign(i, { price: r.price, sector: r.sector, pe: r.pe, pb: r.pb, dy: r.dy, secPe: s?.pe ?? null, secPb: s?.pb ?? null, m1: r.m1, m3: r.m3, rating: r.rating, rsi: r.rsi, avgValue: r.value, foreignNetPct: f && f.vol > 0 ? f.net / f.vol : null, ownerUp: o?.up ?? 0, ownerDown: o?.down ?? 0 });
      const v = verdict(i); const best = v.dims.filter((d) => d.score != null).sort((a, b) => Math.abs(b.score!) - Math.abs(a.score!))[0];
      out.push({ code: r.code, name: r.name, sector: r.sector, price: r.price, value: r.value, stance: v.stance, score: v.score, coverage: v.coverage, top: best ? `${best.name}: ${best.why[0] ?? ""}` : "" });
    }
    return { rows: out, at: idx.at };
  });
}
