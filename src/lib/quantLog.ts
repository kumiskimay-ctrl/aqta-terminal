/**
 * Riwayat hasil backtest agar performa strategi bisa dibandingkan lintas waktu. Murni, tanpa I/O.
 * Satu catatan = satu konfigurasi (strategi, koin, biaya) pada satu hari WIB; menjalankan ulang di hari yang sama menimpa catatan itu.
 * Ini hasil BACKTEST (simulasi historis), bukan paper trading dan bukan kinerja live.
 */
import type { QuantReport } from "@/server/quant/report";

export interface LogRecord {
  key: string;
  day: string;
  at: number;
  kind: "backtest";
  version: string;
  strategy: string;
  coin: string;
  coinB: string;
  feeBps: number;
  slipBps: number;
  verdict: string;
  span: { from: number; to: number; bars: number };
  oos: { sharpe: number; sortino: number; maxDrawdown: number; profitFactor: number | null; winRate: number | null; expectancy: number | null; trades: number; turnoverPerYear: number; totalReturn: number } | null;
  dsr: number | null;
  wfoStability: number;
}

export const LOG_CAP = 400;
const dayWib = (ms: number) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);

export function summarize(r: QuantReport): LogRecord {
  const q = r.request;
  const key = [q.strategy, q.coin, q.strategy === "pairs" ? (q.coinB ?? "") : "", q.feeBps, q.slipBps].join("|");
  const m = r.oos;
  return {
    key, day: dayWib(r.at), at: r.at, kind: "backtest", version: r.version,
    strategy: q.strategy, coin: q.coin, coinB: q.coinB ?? "", feeBps: q.feeBps, slipBps: q.slipBps,
    verdict: r.verdict.level, span: r.span,
    oos: m ? { sharpe: m.sharpe, sortino: m.sortino, maxDrawdown: m.maxDrawdown, profitFactor: m.profitFactor, winRate: m.winRate, expectancy: m.expectancy, trades: m.trades, turnoverPerYear: m.turnoverPerYear, totalReturn: m.totalReturn } : null,
    dsr: r.dsr.dsr, wfoStability: r.wfo.stability,
  };
}

/** Sisipkan catatan: ganti yang berkonfigurasi sama pada hari yang sama, urut terbaru dulu, batasi jumlahnya. */
export function upsertLog(list: LogRecord[], rec: LogRecord, cap = LOG_CAP): LogRecord[] {
  const rest = list.filter((x) => !(x.key === rec.key && x.day === rec.day));
  return [rec, ...rest].sort((a, b) => b.at - a.at).slice(0, cap);
}

export interface LogView extends LogRecord { prevSharpe: number | null; dSharpe: number | null }
/** Tambahkan perubahan Sharpe terhadap uji sebelumnya untuk konfigurasi yang sama. */
export function withDeltas(list: LogRecord[]): LogView[] {
  return list.map((r) => {
    const prev = list.find((x) => x.key === r.key && x.at < r.at && x.day !== r.day);
    const cur = r.oos?.sharpe, p = prev?.oos?.sharpe;
    const ok = typeof cur === "number" && typeof p === "number" && Number.isFinite(cur) && Number.isFinite(p);
    return { ...r, prevSharpe: ok ? (p as number) : null, dSharpe: ok ? (cur as number) - (p as number) : null };
  });
}
