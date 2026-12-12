import { binanceAll, bybitAll, hyperliquidAll, okxAll, type VenueRow } from "./derivs";
import { cached, settled } from "./cache";
import { fetchCandles } from "./analysis";
import { whaleSnapshot } from "./whales";

/** Scanner semua pair: gabungan Binance, Bybit, OKX, Hyperliquid + deteksi sinyal pada kandidat teratas. */

export interface ScanRow {
  coin: string;
  price: number | null;
  ch24h: number | null;
  volUsd: number;
  oiUsd: number | null;
  /** rata-rata funding per 8 jam (%) lintas bursa */
  fundingPct: number | null;
  venues: string[];
}
export interface Opportunity extends ScanRow {
  spike: number;
  signals: string[];
  score: number;
  bias: "UP" | "DOWN" | "-";
  whaleNetUsd: number | null;
}
export interface ScanData {
  at: number;
  stale: boolean;
  status: Record<string, { ok: boolean; err?: string }>;
  opportunities: Opportunity[];
  markets: ScanRow[];
  pairsScanned: number;
  limitations: string[];
}

async function pool<T, R>(items: T[], size: number, fn: (x: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const out: PromiseSettledResult<R>[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        try {
          out[i] = { status: "fulfilled", value: await fn(items[i]) };
        } catch (reason) {
          out[i] = { status: "rejected", reason };
        }
      }
    }),
  );
  return out;
}

function whaleNet(coin: string): number | null {
  try {
    const snap = whaleSnapshot();
    const since = Date.now() - 60 * 60 * 1000;
    let net = 0;
    let any = false;
    for (const e of snap.events) {
      if (e.coin.toUpperCase() !== coin || e.t < since) continue;
      if (e.side === "buy" || e.side === "long") net += e.usd;
      else if (e.side === "sell" || e.side === "short") net -= e.usd;
      else continue;
      any = true;
    }
    return any ? net : null;
  } catch {
    return null;
  }
}

async function compute(): Promise<ScanData> {
  const names = ["Binance", "Bybit", "OKX", "Hyperliquid"] as const;
  const results = await Promise.allSettled([binanceAll(), bybitAll(), okxAll(), hyperliquidAll()]);
  const status: ScanData["status"] = {};
  const rows: VenueRow[] = [];
  results.forEach((r, i) => {
    const v = settled(r);
    if (v) {
      rows.push(...v);
      status[names[i]] = { ok: true };
    } else status[names[i]] = { ok: false, err: r.status === "rejected" ? String((r.reason as Error)?.message ?? r.reason) : "gagal" };
  });
  if (!rows.length) throw new Error("Semua bursa gagal dihubungi");

  const by = new Map<string, VenueRow[]>();
  for (const r of rows) {
    if (!r.coin || !Number.isFinite(r.price ?? NaN)) continue;
    const a = by.get(r.coin) ?? [];
    a.push(r);
    by.set(r.coin, a);
  }
  const markets: ScanRow[] = [...by.entries()]
    .map(([coin, list]) => {
      const fund = list.map((x) => x.funding).filter((x): x is number => x != null);
      const oi = list.map((x) => x.oiUsd).filter((x): x is number => x != null);
      const main = list.find((x) => x.venue === "Binance") ?? list[0];
      return {
        coin,
        price: main.price,
        ch24h: main.ch24h,
        volUsd: list.reduce((s, x) => s + (x.volumeUsd ?? 0), 0),
        oiUsd: oi.length ? oi.reduce((s, x) => s + x, 0) : null,
        fundingPct: fund.length ? (fund.reduce((s, x) => s + x, 0) / fund.length) * 100 : null,
        venues: list.map((x) => x.venue),
      };
    })
    .sort((a, b) => b.volUsd - a.volUsd);

  const candidates = markets.filter((m) => m.volUsd >= 3_000_000).slice(0, 36);
  const deep = await pool(candidates, 6, async (m): Promise<Opportunity> => {
    const { bars } = await fetchCandles(m.coin, "1h", 40);
    const k = bars.slice(0, -1);
    const cur = k[k.length - 1];
    const prev = k.slice(-21, -1);
    const avg = prev.reduce((s, x) => s + x.v, 0) / prev.length;
    const hi = Math.max(...prev.map((x) => x.h));
    const lo = Math.min(...prev.map((x) => x.l));
    const spike = avg ? cur.v / avg : 0;
    const signals: string[] = [];
    let score = 0;
    let bias = 0;
    if (spike >= 3) {
      score += 3;
      signals.push(`Volume spike ${spike.toFixed(1)}x`);
    } else if (spike >= 2) {
      score += 2;
      signals.push(`Volume naik ${spike.toFixed(1)}x (tidak biasa)`);
    }
    if (cur.c > hi) {
      score += 2;
      bias++;
      signals.push("Breakout atas 20 jam");
    }
    if (cur.c < lo) {
      score += 2;
      bias--;
      signals.push("Breakdown bawah 20 jam");
    }
    if (cur.h > hi && cur.c < hi) {
      score += 2;
      bias--;
      signals.push("Sweep high lalu ditolak");
    }
    if (cur.l < lo && cur.c > lo) {
      score += 2;
      bias++;
      signals.push("Sweep low lalu ditolak");
    }
    if (m.fundingPct !== null && Math.abs(m.fundingPct) >= 0.05) {
      score += 1;
      signals.push(`Funding ekstrem ${m.fundingPct.toFixed(3)}%`);
    }
    if (m.ch24h !== null && Math.abs(m.ch24h) >= 8) {
      score += 1;
      signals.push(`Gerak 24j ${m.ch24h.toFixed(1)}%`);
    }
    const w = whaleNet(m.coin);
    if (w !== null && Math.abs(w) >= 1_000_000) {
      score += 2;
      bias += w > 0 ? 1 : -1;
      signals.push(`Whale net ${w > 0 ? "beli" : "jual"} $${(Math.abs(w) / 1e6).toFixed(1)}M (1 jam)`);
    }
    return { ...m, spike, signals, score, bias: bias > 0 ? "UP" : bias < 0 ? "DOWN" : "-", whaleNetUsd: w };
  });

  const opportunities = deep
    .flatMap((d) => (d.status === "fulfilled" && d.value.score > 0 ? [d.value] : []))
    .sort((a, b) => b.score - a.score || b.volUsd - a.volUsd)
    .slice(0, 20);

  return {
    at: Date.now(),
    stale: false,
    status,
    opportunities,
    markets: markets.slice(0, 80),
    pairsScanned: markets.length,
    limitations: [
      `${markets.length} pair perpetual dipindai di ${Object.values(status).filter((s) => s.ok).length} bursa; deteksi mendalam (volume, breakout, sweep) untuk 36 pair dengan volume terbesar pada timeframe 1 jam.`,
      "Sinyal whale hanya dari feed whale terminal (trade besar OKX/Coinbase, posisi Hyperliquid) dan aktif bila pemantau whale sedang berjalan.",
      "Likuidasi dan heatmap lengkap ada di modul Derivatif.",
    ],
  };
}

export async function scanAll(): Promise<ScanData> {
  const r = await cached("analyst:scan", 45_000, compute);
  return { ...r.value, at: r.at, stale: r.stale };
}
