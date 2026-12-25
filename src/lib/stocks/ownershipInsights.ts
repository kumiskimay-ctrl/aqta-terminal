import type { Change, InvAgg, InvType, Structure } from "./ownership";

export interface Insights {
  issuers: number;
  /** jumlah emiten yang pemegang terbesarnya di atas batas tertentu */
  concentration: { over50: number; over75: number; over90: number };
  /** rata-rata persen yang dipegang tiap jenis pemegang per emiten (tanpa bobot nilai pasar) */
  typeAvg: { type: InvType; avg: number }[];
  /** rata-rata persen pemegang asing per emiten */
  foreignAvg: number;
  /** emiten dengan sisa di luar ≥1% paling kecil: bagian yang beredar di publik kecil */
  thin: Structure[];
  foreign: Structure[];
  widest: InvAgg[];
  treasury: Structure[];
  scrip: Structure[];
  moves: { up: Change[]; down: Change[]; fresh: Change[]; exits: Change[] } | null;
}

const top = <T,>(xs: T[], by: (x: T) => number, n: number, dir: 1 | -1 = -1) => [...xs].sort((a, b) => dir * (by(a) - by(b))).slice(0, n);

export function buildInsights(structs: Structure[], invs: InvAgg[], chg: Change[] | null, n = 8): Insights {
  const m = structs.length || 1;
  const typeSum = new Map<InvType, number>();
  let foreign = 0;
  for (const s of structs) {
    foreign += s.foreignPct;
    for (const [t, v] of Object.entries(s.byType) as [InvType, number][]) typeSum.set(t, (typeSum.get(t) ?? 0) + v);
  }
  const moves = chg
    ? {
        up: top(chg.filter((c) => c.kind === "NAIK"), (c) => c.dPct, n),
        down: top(chg.filter((c) => c.kind === "TURUN"), (c) => c.dPct, n, 1),
        fresh: top(chg.filter((c) => c.kind === "BARU"), (c) => c.dPct, n),
        exits: top(chg.filter((c) => c.kind === "KELUAR"), (c) => c.dPct, n, 1),
      }
    : null;
  return {
    issuers: structs.length,
    concentration: {
      over50: structs.filter((s) => s.top1 > 50).length,
      over75: structs.filter((s) => s.top1 > 75).length,
      over90: structs.filter((s) => s.top1 > 90).length,
    },
    typeAvg: [...typeSum].map(([type, v]) => ({ type, avg: v / m })).sort((a, b) => b.avg - a.avg),
    foreignAvg: foreign / m,
    thin: top(structs.filter((s) => s.disclosed > 0), (s) => s.rest, n, 1),
    foreign: top(structs.filter((s) => s.foreignPct > 0), (s) => s.foreignPct, n),
    widest: top(invs.filter((i) => i.n >= 2), (i) => i.n, n),
    treasury: top(structs.filter((s) => s.treasury), (s) => s.treasury?.pct ?? 0, n),
    scrip: top(structs.filter((s) => s.scripPct > 0), (s) => s.scripPct, n),
    moves,
  };
}
