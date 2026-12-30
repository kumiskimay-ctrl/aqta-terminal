import { buildConsensus, type Consensus, type QuantIn, type TechIn } from "@/lib/consensus";
import { analyzeCoin, type Analysis } from "./analysis";
import { cached } from "./cache";
import { loadIntel } from "./intel";
import { whaleVerdict } from "./whaleIntel";
import { loadMarkets } from "./markets";
import { fearGreedLatest } from "./fearGreed";
import { quantDecision, type QuantDecision } from "./quant/decision";
import { toUnifiedRow, type UnifiedRow } from "@/lib/signal";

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

const normCoin = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/USDT$/, "");

/**
 * Verdict terpadu satu koin, disimpan 5 menit. Kartu satu koin, papan sinyal, scanner, dan tabel quant membaca entri yang SAMA,
 * jadi angkanya tidak mungkin berbeda antar layar.
 */
export async function coinConsensus(coinIn: string): Promise<ConsensusPayload> {
  const coin = normCoin(coinIn);
  if (!/^[A-Z0-9]{1,15}$/.test(coin)) throw new Error("Koin tidak valid");
  return (await cached(`consensus:${coin}`, 5 * 60_000, () => buildCoinConsensus(coin))).value;
}

/** Sinyal terpadu banyak koin sekaligus (untuk tabel). Maksimal 4 koin dihitung bersamaan dan dibatasi waktu; sisanya dikembalikan sebagai `pending` dan terisi pada pemanggilan berikutnya. */
export async function unifiedRows(coinsIn: string[], budgetMs = 40_000): Promise<{ rows: UnifiedRow[]; pending: string[]; failed: string[] }> {
  const coins = [...new Set(coinsIn.map(normCoin).filter((c) => /^[A-Z0-9]{1,15}$/.test(c)))].slice(0, 24);
  const rows: UnifiedRow[] = [], pending: string[] = [], failed: string[] = [];
  const deadline = Date.now() + budgetMs;
  let i = 0;
  const worker = async () => {
    while (i < coins.length) {
      const c = coins[i++];
      if (Date.now() > deadline) { pending.push(c); continue; }
      try {
        const p = await Promise.race([coinConsensus(c), new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 25_000))]);
        rows.push(toUnifiedRow(c, p.price, p.at, p.consensus));
      } catch {
        failed.push(c);
      }
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return { rows, pending, failed };
}

/** Menjalankan kedua mesin (cache yang sama dengan halaman masing-masing) lalu memadukan hasilnya dengan aturan deterministik. */
async function buildCoinConsensus(coin: string): Promise<ConsensusPayload> {
  const [ta, qd] = await Promise.allSettled([cached(`analyst:analyze:${coin}`, 45_000, () => analyzeCoin(coin)), quantDecision(coin)]);
  const timeout = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
  const [intel, mk, fng, wv] = await Promise.allSettled([loadIntel(), cached("markets-ctx", 90_000, () => loadMarkets()), fearGreedLatest(), timeout(whaleVerdict(coin, null), 7_000)]);
  const a = ta.status === "fulfilled" ? ta.value.value : null;
  const q = qd.status === "fulfilled" ? qd.value : null;
  const techIn: TechIn | null = a ? { decision: a.decision, confidence: a.confidence, validity: a.validity, warnings: a.warnings, levels: a.levels } : null;
  const quantIn: QuantIn | null = q ? { decision: q.decision, evidenceLevel: q.evidenceLevel, confidence: q.confidence, horizonDays: q.horizonDays, warnings: q.warnings, whyWait: q.evidence.whyWait, regime: q.regime.regime, levels: q.levels, sizing: q.sizing ? { riskPctEquity: q.sizing.riskPctEquity, positionPctEquity: q.sizing.positionPctEquity } : null } : null;
  const rows = mk.status === "fulfilled" ? mk.value.value : [];
  const me = rows.find((r) => r.symbol.toUpperCase() === coin);
  const btc = rows.find((r) => r.symbol.toUpperCase() === "BTC");
  const top = rows.filter((r) => (r.rank ?? 999) <= 100 && (r.volume ?? 0) > 1_000_000 && r.ch7d != null);
  const regs = intel.status === "fulfilled" ? intel.value.value.regimes : [];
  const reg = (m: string) => { const r = regs.find((x) => x.market === m); return r ? { label: r.label, score: r.score } : null; };
  const ctx = {
    coin,
    fundingPct: a?.derivatives?.fundingPct ?? null,
    regimeCrypto: reg("Kripto"),
    regimeGlobal: reg("Global"),
    fng: fng.status === "fulfilled" ? { value: fng.value.value, label: fng.value.label } : null,
    coinCh7d: me?.ch7d ?? null,
    coinCh30d: me?.ch30d ?? null,
    btcCh30d: btc?.ch30d ?? null,
    whale: wv.status === "fulfilled" ? { lean: wv.value.lean, score: wv.value.score, evidence: wv.value.evidence.length, confidence: wv.value.confidence, summary: wv.value.evidence.slice(0, 2).map((e) => `${e.label}: ${e.value}`).join("; ") } : null,
    breadth7d: top.length >= 30 ? top.filter((r) => r.ch7d! > 0).length / top.length : null,
  };
  return {
    coin,
    at: Date.now(),
    price: a?.price ?? q?.price ?? null,
    consensus: buildConsensus(techIn, quantIn, ctx),
    tech: a ? { decision: a.decision, confidence: a.confidence, validity: a.validity, score: a.score, source: a.source, levels: a.levels, derivatives: a.derivatives, tfs: a.tfs.map((t) => ({ tf: t.tf, score: t.score })), conclusion: a.conclusion } : null,
    quant: q ? { decision: q.decision, evidenceLevel: q.evidenceLevel, confidence: q.confidence, composite: q.composite, horizonDays: q.horizonDays, regime: q.regime.regime, levels: q.levels, sizing: q.sizing, win: q.calibrated ? { rate: q.calibrated.winRate, ciLow: q.calibrated.ciLow, ciHigh: q.calibrated.ciHigh, expectancy: q.calibrated.expectancy, n: q.calibrated.n, nEff: q.calibrated.nEff } : null } : null,
    errors: { ...(ta.status === "rejected" ? { tech: msg(ta.reason) } : {}), ...(qd.status === "rejected" ? { quant: msg(qd.reason) } : {}) },
  };
}
