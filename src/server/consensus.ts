import { buildConsensus, type Consensus, type QuantIn, type TechIn } from "@/lib/consensus";
import { analyzeCoin, type Analysis } from "./analysis";
import { cached } from "./cache";
import { quantDecision, type QuantDecision } from "./quant/decision";

export interface ConsensusPayload {
  coin: string;
  at: number;
  price: number | null;
  consensus: Consensus;
  tech: { decision: Analysis["decision"]; confidence: number | null; validity: Analysis["validity"]; score: number; source: string; levels: Analysis["levels"]; derivatives: Analysis["derivatives"]; tfs: { tf: string; score: number }[]; conclusion: string } | null;
  quant: { decision: QuantDecision["decision"]; evidenceLevel: QuantDecision["evidenceLevel"]; confidence: number | null; composite: number; horizonDays: number; regime: string; levels: QuantDecision["levels"]; sizing: QuantDecision["sizing"]; win: { rate: number; ciLow: number; ciHigh: number; expectancy: number; n: number; nEff: number } | null } | null;
  errors: { tech?: string; quant?: string };
}

const msg = (e: unknown) => (e instanceof Error ? e.message : "gagal");

/** Menjalankan kedua mesin (cache yang sama dengan halaman masing-masing) lalu memadukan hasilnya dengan aturan deterministik. */
export async function coinConsensus(coinIn: string): Promise<ConsensusPayload> {
  const coin = coinIn.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/USDT$/, "");
  if (!/^[A-Z0-9]{1,15}$/.test(coin)) throw new Error("Koin tidak valid");
  const [ta, qd] = await Promise.allSettled([cached(`analyst:analyze:${coin}`, 45_000, () => analyzeCoin(coin)), quantDecision(coin)]);
  const a = ta.status === "fulfilled" ? ta.value.value : null;
  const q = qd.status === "fulfilled" ? qd.value : null;
  const techIn: TechIn | null = a ? { decision: a.decision, confidence: a.confidence, validity: a.validity, warnings: a.warnings, levels: a.levels } : null;
  const quantIn: QuantIn | null = q ? { decision: q.decision, evidenceLevel: q.evidenceLevel, confidence: q.confidence, horizonDays: q.horizonDays, warnings: q.warnings, whyWait: q.evidence.whyWait, regime: q.regime.regime, levels: q.levels, sizing: q.sizing ? { riskPctEquity: q.sizing.riskPctEquity, positionPctEquity: q.sizing.positionPctEquity } : null } : null;
  return {
    coin,
    at: Date.now(),
    price: a?.price ?? q?.price ?? null,
    consensus: buildConsensus(techIn, quantIn),
    tech: a ? { decision: a.decision, confidence: a.confidence, validity: a.validity, score: a.score, source: a.source, levels: a.levels, derivatives: a.derivatives, tfs: a.tfs.map((t) => ({ tf: t.tf, score: t.score })), conclusion: a.conclusion } : null,
    quant: q ? { decision: q.decision, evidenceLevel: q.evidenceLevel, confidence: q.confidence, composite: q.composite, horizonDays: q.horizonDays, regime: q.regime.regime, levels: q.levels, sizing: q.sizing, win: q.calibrated ? { rate: q.calibrated.winRate, ciLow: q.calibrated.ciLow, ciHigh: q.calibrated.ciHigh, expectancy: q.calibrated.expectancy, n: q.calibrated.n, nEff: q.calibrated.nEff } : null } : null,
    errors: { ...(ta.status === "rejected" ? { tech: msg(ta.reason) } : {}), ...(qd.status === "rejected" ? { quant: msg(qd.reason) } : {}) },
  };
}
