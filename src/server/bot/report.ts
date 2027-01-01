import { DEFAULT_CONFIG, type Config } from "./config";
import { decideCycle, guard, PaperBroker, type Ctx } from "./engine";
import { initialState, type Fill } from "./portfolio";
import { MIN_BARS, type Bar } from "./strategy";

export interface Summary {
  days: number; trades: number; ret: number; fees: number; maxDd: number; winRate: number | null; buyHold: number; buyHoldDd: number;
  killed: string | null; killedAt: number | null; recent: number; t: number[]; equity: number[]; hold: number[];
}

const drawdown = (eq: number[]) => { let p = eq[0], d = 0; for (const v of eq) { p = Math.max(p, v); d = Math.max(d, 1 - v / p); } return d; };

/** Putar ulang sejarah dengan mesin yang sama dengan mode latihan. Pembanding: beli BTC lalu diamkan. */
export async function replay(data: Record<string, Bar[]>, cfg: Config = DEFAULT_CONFIG): Promise<Summary> {
  const btc = data.BTC;
  if (!btc || btc.length < MIN_BARS + 2) throw new Error("Data terlalu pendek");
  const times = btc.slice(MIN_BARS - 1).map((b) => b.t);
  const ptr: Record<string, number> = {};
  const fills: Fill[] = [];
  const s = initialState(cfg.capital, times[0]);
  const ctx: Ctx = { cfg, broker: new PaperBroker(cfg), save: () => {}, log: (f) => fills.push(f) };
  const eq = [s.equity], hold = [cfg.capital], at = [times[0]];
  const start = btc[MIN_BARS - 1].c;
  let killedAt: number | null = null;
  const DAY = 86_400_000, perDay = (btc[1].t - btc[0].t) / DAY;
  for (const t of times) {
    const hist: Record<string, Bar[]> = {}, px: Record<string, Bar> = {};
    for (const [coin, bars] of Object.entries(data)) {
      let i = ptr[coin] ?? 0;
      while (i < bars.length && bars[i].t <= t) i++;
      ptr[coin] = i;
      hist[coin] = bars.slice(Math.max(0, i - 600), i);
      if (i && bars[i - 1].t === t) px[coin] = bars[i - 1];
    }
    for (const p of Object.values(s.positions)) if (p.qty < 0) s.cash -= -p.qty * p.mark * cfg.fundingPerDay * perDay;
    await guard(s, ctx, px, t);
    await decideCycle(s, ctx, hist, t, true);
    if (s.killed && killedAt === null) killedAt = t;
    eq.push(s.equity); at.push(t);
    hold.push((cfg.capital * px.BTC.c) / start);
  }
  const closed = fills.filter((f) => f.pnl !== undefined);
  const end = at[at.length - 1];
  const back = at.findIndex((t) => t >= end - 730 * DAY);
  // grafik cukup satu titik per hari; penurunan terdalam tetap dihitung dari semua titik
  const daily = at.map((_, i) => i).filter((i) => i === at.length - 1 || Math.floor(at[i] / DAY) !== Math.floor(at[i + 1] / DAY));
  return {
    days: Math.round((end - at[0]) / DAY), trades: closed.length, ret: s.equity / cfg.capital - 1, maxDd: drawdown(eq),
    fees: fills.reduce((a, f) => a + f.fee, 0) / cfg.capital,
    winRate: closed.length ? closed.filter((f) => f.pnl! > 0).length / closed.length : null,
    buyHold: hold[hold.length - 1] / cfg.capital - 1, buyHoldDd: drawdown(hold), killed: s.killed, killedAt,
    recent: eq[eq.length - 1] / eq[Math.max(0, back)] - 1,
    t: daily.map((i) => at[i]), equity: daily.map((i) => eq[i]), hold: daily.map((i) => hold[i]),
  };
}
