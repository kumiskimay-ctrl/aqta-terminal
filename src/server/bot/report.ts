import { DEFAULT_CONFIG, type Config } from "./config";
import { closePosition, decideCycle, guard, PaperBroker, type Ctx } from "./engine";
import { initialState, type Fill } from "./portfolio";
import { MIN_BARS, type Bar } from "./strategy";

export interface Summary {
  days: number; roundTrips: number; daily: number[]; trades: number; ret: number; fees: number; maxDd: number; winRate: number | null; buyHold: number; buyHoldDd: number;
  killed: string | null; killedAt: number | null; recent: number; t: number[]; equity: number[]; hold: number[];
}

const drawdown = (eq: number[]) => { let p = eq[0], d = 0; for (const v of eq) { p = Math.max(p, v); d = Math.max(d, 1 - v / p); } return d; };

/** stress = pengali biaya; delay = jumlah lilin keterlambatan keputusan sebelum order dikirim */
export interface ReplayOptions {
  stress?: number; delay?: number;
  /** koin penentu jam dan pembanding (bawaan: BTC bila ada, kalau tidak riwayat terpanjang) */
  ref?: string;
  /** sumber keputusan lain, mis. pemindai seluruh koin */
  signals?: (t: number, held: Record<string, number>) => ReturnType<NonNullable<Ctx["signals"]>>;
}
/** potongan harga saat koin yang dipegang berhenti diperdagangkan */
const DELIST_HAIRCUT = 0.3;

/**
 * Putar ulang sejarah dengan mesin yang sama dengan mode latihan. Pembanding: beli koin acuan lalu diamkan.
 * Keputusan dibuat pada lilin yang sudah tutup dan diisi pada harga BUKA lilin berikutnya.
 */
export async function replay(data: Record<string, Bar[]>, cfg: Config = DEFAULT_CONFIG, opt: ReplayOptions = {}): Promise<Summary> {
  const ref = opt.ref ?? (data.BTC ? "BTC" : Object.keys(data).sort((a, b) => data[b].length - data[a].length)[0]);
  const btc = data[ref];
  if (!btc || btc.length < MIN_BARS + 2) throw new Error("Data terlalu pendek");
  const times = btc.slice(MIN_BARS - 1).map((b) => b.t);
  const ptr: Record<string, number> = {};
  const fills: Fill[] = [];
  const s = initialState(cfg.capital, times[0]);
  const ctx: Ctx = { cfg, broker: new PaperBroker(cfg, opt.stress ?? 1), save: () => {}, log: (f) => fills.push(f) };
  const delay = opt.delay ?? 0;
  const eq: number[] = [], hold: number[] = [], at: number[] = [];
  const start = btc[MIN_BARS - 1].c;
  let killedAt: number | null = null;
  const DAY = 86_400_000, perDay = (btc[1].t - btc[0].t) / DAY;
  for (let n = 0; n < times.length; n++) {
    const t = times[n], seen = times[n - delay]; // `seen` = lilin terbaru yang dipakai memutuskan
    const hist: Record<string, Bar[]> = {}, px: Record<string, Bar> = {}, next: Record<string, number> = {}, ended: string[] = [];
    for (const [coin, bars] of Object.entries(data)) {
      let i = ptr[coin] ?? 0;
      while (i < bars.length && bars[i].t <= t) i++;
      ptr[coin] = i;
      let j = i;
      while (j > 0 && seen !== undefined && bars[j - 1].t > seen) j--;
      if (!opt.signals) hist[coin] = bars.slice(Math.max(0, j - 600), j);
      if (i && bars[i - 1].t === t) px[coin] = bars[i - 1];
      if (i < bars.length) next[coin] = bars[i].o;
      else if (bars[bars.length - 1].t < t) ended.push(coin);
    }
    // futures: funding dianggap biaya di kedua arah (hati-hati); spot dengan short: hanya short
    for (const p of Object.values(s.positions)) if (p.qty < 0 || cfg.market === "futures") s.cash -= Math.abs(p.qty) * p.mark * cfg.fundingPerDay * perDay;
    await guard(s, ctx, px, t);
    for (const coin of ended) if (s.positions[coin]) await closePosition(s, ctx, coin, s.positions[coin].mark * (1 - DELIST_HAIRCUT), t, "koin dihapus bursa");
    eq.push(s.equity); at.push(t); // dicatat sebelum order, yang baru terisi pada lilin berikutnya
    hold.push((cfg.capital * (px[ref]?.c ?? start)) / start);
    // lilin terakhir tidak punya harga isi berikutnya, jadi tidak ada keputusan baru
    if (seen !== undefined && n < times.length - 1) {
      ctx.quote = next;
      if (opt.signals) ctx.signals = (held) => opt.signals!(seen, held);
      await decideCycle(s, ctx, hist, seen, true);
      ctx.quote = undefined;
    }
    if (s.killed && killedAt === null) killedAt = t;
  }
  const closed = fills.filter((f) => f.pnl !== undefined);
  const end = at[at.length - 1];
  const back = at.findIndex((t) => t >= end - 730 * DAY);
  // grafik cukup satu titik per hari; penurunan terdalam tetap dihitung dari semua titik
  const daily = at.map((_, i) => i).filter((i) => i === at.length - 1 || Math.floor(at[i] / DAY) !== Math.floor(at[i + 1] / DAY));
  return {
    days: Math.round((end - at[0]) / DAY), roundTrips: s.closed, trades: closed.length,
    daily: daily.slice(1).map((i, k) => eq[i] / eq[daily[k]] - 1), ret: s.equity / cfg.capital - 1, maxDd: drawdown(eq),
    fees: fills.reduce((a, f) => a + f.fee, 0) / cfg.capital,
    winRate: closed.length ? closed.filter((f) => f.pnl! > 0).length / closed.length : null,
    buyHold: hold[hold.length - 1] / cfg.capital - 1, buyHoldDd: drawdown(hold), killed: s.killed, killedAt,
    recent: eq[eq.length - 1] / eq[Math.max(0, back)] - 1,
    t: daily.map((i) => at[i]), equity: daily.map((i) => eq[i]), hold: daily.map((i) => hold[i]),
  };
}
