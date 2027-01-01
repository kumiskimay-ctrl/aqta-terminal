import { DEFAULT_CONFIG, initialState, step, warmup, type Bar, type Config, type Fill } from "./engine";

export interface Summary { days: number; trades: number; ret: number; maxDd: number; winRate: number | null; buyHold: number; buyHoldDd: number; killed: string | null;
  killedAt: number | null; t: number[]; equity: number[]; hold: number[] }

const drawdown = (eq: number[]) => { let p = eq[0], d = 0; for (const v of eq) { p = Math.max(p, v); d = Math.max(d, 1 - v / p); } return d; };

/** Putar ulang sejarah dengan mesin yang sama dengan mode PAPER, dibandingkan beli lalu diamkan. */
export function replay(data: Record<string, Bar[]>, c: Config = DEFAULT_CONFIG): Summary {
  const times = [...new Set(Object.values(data).flatMap((b) => b.map((x) => x.t)))].sort((a, b) => a - b).slice(warmup(c) - 1);
  if (times.length < 2) throw new Error("Data terlalu pendek");
  const ptr: Record<string, number> = {};
  let s = initialState(c);
  const eq = [s.equity], fills: Fill[] = [], hold = [c.startEquity];
  let prevPx: Record<string, number> = {};
  let killedAt: number | null = null;
  for (const t of times) {
    const hist: Record<string, Bar[]> = {};
    const px: Record<string, number> = {};
    for (const [coin, bars] of Object.entries(data)) {
      let i = ptr[coin] ?? 0;
      while (i < bars.length && bars[i].t <= t) i++;
      ptr[coin] = i;
      hist[coin] = bars.slice(Math.max(0, i - warmup(c) - 1), i);
      if (i) px[coin] = bars[i - 1].c;
    }
    const r = step(s, hist, c, t);
    s = r.state;
    if (s.killed && killedAt === null) killedAt = t;
    fills.push(...r.fills);
    eq.push(s.equity);
    const ch = Object.keys(px).filter((k) => prevPx[k]).map((k) => px[k] / prevPx[k] - 1);
    hold.push(hold[hold.length - 1] * (1 + (ch.length ? ch.reduce((a, b) => a + b, 0) / ch.length : 0)));
    prevPx = px;
  }
  const closed = fills.filter((f) => f.pnl !== undefined);
  return {
    days: times.length, trades: closed.length,
    ret: s.equity / c.startEquity - 1, maxDd: drawdown(eq),
    winRate: closed.length ? closed.filter((f) => f.pnl! > 0).length / closed.length : null,
    buyHold: hold[hold.length - 1] / c.startEquity - 1, buyHoldDd: drawdown(hold), killed: s.killed,
    killedAt, t: [times[0], ...times], equity: eq, hold,
  };
}
