/**
 * Portofolio multi-strategi dari deret return OOS laporan Quant Lab yang sudah ada (walk-forward, setelah biaya).
 * Strategi yang gagal dimuat dilaporkan apa adanya; tidak ada data yang diisi atau diperkirakan.
 */
import { cached } from "../cache";
import { alignStreams, portfolioReport, type PortfolioReport } from "./portfolio";
import { quantReport, type StrategyId } from "./report";

export interface PortfolioIntel {
  coin: string;
  at: number;
  stale?: boolean;
  streams: { id: string; name: string; verdict: string; oosBars: number; sharpe: number | null }[];
  failed: { id: string; reason: string }[];
  report: PortfolioReport | null;
}

const SET: StrategyId[] = ["tsmom", "xsmom", "rotation", "carry", "cvd"];

async function build(coin: string): Promise<Omit<PortfolioIntel, "at" | "stale">> {
  const res = await Promise.allSettled(SET.map((strategy) => quantReport({ strategy, coin, feeBps: 5, slipBps: 2 })));
  const ok: { id: string; name: string; verdict: string; oosBars: number; sharpe: number | null; t: number[]; r: number[] }[] = [];
  const failed: PortfolioIntel["failed"] = [];
  res.forEach((r, i) => {
    const id = SET[i];
    if (r.status === "rejected") return void failed.push({ id, reason: String((r.reason as Error)?.message ?? r.reason).slice(0, 120) });
    const rep = r.value;
    if (!rep.oosSeries || rep.oosSeries.r.length < 200 || !rep.oos) return void failed.push({ id, reason: "Deret OOS tidak tersedia atau terlalu pendek" });
    ok.push({ id, name: rep.spec.name, verdict: rep.verdict.level, oosBars: rep.oosSeries.r.length, sharpe: rep.oos.sharpe, t: rep.oosSeries.t, r: rep.oosSeries.r });
  });
  const streams = ok.map(({ id, name, verdict, oosBars, sharpe }) => ({ id, name, verdict, oosBars, sharpe }));
  if (ok.length < 2) return { coin, streams, failed, report: null };
  const aligned = alignStreams(ok.map((o) => ({ name: o.name, t: o.t, r: o.r })));
  return { coin, streams, failed, report: portfolioReport(aligned) };
}

export async function portfolioIntel(coinIn: string): Promise<PortfolioIntel> {
  const coin = coinIn.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/USDT$/, "") || "BTC";
  const r = await cached(`qportfolio:v1:${coin}`, 6 * 3_600_000, () => build(coin));
  return { ...r.value, at: r.at, stale: r.stale };
}
