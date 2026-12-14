/** Semua fitur pada indeks i hanya memakai data sampai i (tanpa look-ahead). */
export interface Day { t: number; p: number; mvrv: number | null }
export interface Feat { p: number; ath: number; dd: number; sma: number; ema: number; rsi: number; vol: number; z: number; mayerPct: number; mvrvPct: number | null; cheap: number; regime: string }

const H = 90;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
const sd = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
const pctile = (v: number, a: number[]) => a.filter((x) => x <= v).length / Math.max(a.length, 1);

export function features(days: Day[]): (Feat | null)[] {
  let ath = 0, ema = days[0]?.p ?? 0, up = 0, down = 0;
  const mayers: number[] = [], mvrvs: number[] = [], smas: number[] = [];
  return days.map((d, i) => {
    ath = Math.max(ath, d.p);
    ema += (d.p - ema) * (2 / 201);
    const ch = i ? d.p - days[i - 1].p : 0;
    up += (Math.max(ch, 0) - up) / 14;
    down += (Math.max(-ch, 0) - down) / 14;
    if (i < 200) return null;
    const win = days.slice(i - 199, i + 1).map((x) => x.p);
    const sma = mean(win);
    smas.push(sma); mayers.push(d.p / sma);
    if (d.mvrv != null) mvrvs.push(d.mvrv);
    const rets = days.slice(i - 30, i + 1).map((x) => x.p).map((p, k, a) => (k ? Math.log(p / a[k - 1]) : 0)).slice(1);
    const vol = sd(rets) * Math.sqrt(365);
    const rsi = 100 - 100 / (1 + up / Math.max(down, 1e-9));
    const mayerPct = pctile(d.p / sma, mayers.slice(-1460));
    const mvrvPct = d.mvrv != null ? pctile(d.mvrv, mvrvs.slice(-1460)) : null;
    const dd = 1 - d.p / ath;
    const cheap = mean([1 - mayerPct, 1 - (mvrvPct ?? mayerPct), clamp(dd / 0.75), clamp((70 - rsi) / 40)]);
    const rising = sma > (smas[smas.length - 31] ?? sma);
    const regime = d.p > sma && rising ? "Bull" : d.p < sma && !rising ? "Bear" : "Transisi";
    return { p: d.p, ath, dd, sma, ema, rsi, vol, z: (d.p - sma) / sd(win), mayerPct, mvrvPct, cheap, regime };
  });
}

export interface Layer { price: number; drop: number; fill: number; weight: number }
export interface Plan { base: number; value: number; dip: number; now: number; inLayers: number; layers: Layer[] }

/** Kedalaman layer = kuantil penurunan historis 90 hari, dinormalisasi volatilitas. */
export function plan(days: Day[], feats: (Feat | null)[], i: number, price: number): Plan | null {
  const f = feats[i];
  if (!f) return null;
  const scale = Math.sqrt(H / 365);
  const drops: number[] = [];
  for (let j = 200; j + H <= i; j += 3) {
    let low = days[j + 1].p;
    for (let k = j + 2; k <= j + H; k++) low = Math.min(low, days[k].p);
    drops.push(Math.max(0, 1 - low / days[j].p) / (feats[j]!.vol * scale));
  }
  if (drops.length < 100) return null;
  drops.sort((a, b) => a - b);
  let prev = 0;
  const raw = [0.35, 0.55, 0.75, 0.9].map((q, k) => {
    // Jarak minimum antar layer mencegah harga yang berimpit.
    const drop = clamp(Math.max(drops[Math.floor(q * (drops.length - 1))] * f.vol * scale, prev + 0.03), 0, 0.8);
    prev = drop;
    return { drop, price: price * (1 - drop), fill: 1 - q, weight: 1 + k * (1.2 - f.cheap) };
  });
  const total = raw.reduce((s, l) => s + l.weight, 0);
  // Satu metode: DCA dasar + tambahan valuasi + tambahan saat koreksi + layer limit.
  const base = 0.04;
  const dip = isDip(days, i, price) ? 0.15 : 0;
  const value = clamp((0.55 * f.cheap ** 2) * clamp(0.6 / f.vol, 0.6, 1.2) * (f.regime === "Bear" && f.rsi < 50 ? 0.8 : 1), 0, 0.5);
  return { base, value, dip, now: base + value + dip, inLayers: 0.45 + 0.4 * f.cheap, layers: raw.map((l) => ({ ...l, weight: l.weight / total })) };
}

/** Harga minimal 20% di bawah puncak 90 hari. */
export const isDip = (days: Day[], i: number, p: number) => p <= 0.8 * Math.max(...days.slice(Math.max(0, i - 90), i + 1).map((d) => d.p));

export interface Result { name: string; btc: number; avg: number; used: number; cash: number; value: number; xirr: number; cagr: number; mdd: number }

/** Setoran $1.000 per bulan. Order limit terisi jika harga penutupan harian menyentuhnya. */
export function backtest(days: Day[], feats: (Feat | null)[], from: number, to: number): Result[] {
  const M = 1000;
  const idx = days.map((_, i) => i).filter((i) => days[i].t >= from && days[i].t < to && feats[i]);
  if (idx.length < 60) return [];
  const month = (i: number) => new Date(days[i].t * 1000).getUTCMonth();
  const starts = idx.filter((i, k) => !k || month(i) !== month(idx[k - 1]));
  const isStart = new Set(starts);
  const end = idx[idx.length - 1];
  const years = (days[end].t - days[idx[0]].t) / 31557600;

  return ["Metode Gabungan", "Fixed DCA", "Adaptive DCA", "Layered Buying", "Buy the Dip", "Buy & Hold"].map((name) => {
    let cash = 0, btc = 0, used = 0, paid = 0, peak = 0, mdd = 0;
    let orders: { price: number; usd: number }[] = [];
    const flows: [number, number][] = [];
    let dipUsed = false;
    const buy = (usd: number, p: number) => { const v = Math.min(usd, cash); if (v <= 0) return; cash -= v; used += v; btc += (v * 0.999) / p; };
    for (const i of idx) {
      const p = days[i].p;
      const add = name === "Buy & Hold" ? (i === idx[0] ? M * starts.length : 0) : isStart.has(i) ? M : 0;
      if (add) { cash += add; paid += add; flows.push([days[i].t, -add]); }
      if (name === "Fixed DCA" || name === "Buy & Hold") buy(cash, p);
      else if (name === "Adaptive DCA" && add) buy(M * (0.25 + 1.75 * feats[i]!.cheap), p);
      else if (name === "Buy the Dip") { if (isDip(days, i, p)) buy(cash, p); }
      else if (name === "Layered Buying" || name === "Metode Gabungan") {
        const full = name === "Metode Gabungan";
        if (add) dipUsed = false;
        orders = orders.filter((o) => (p <= o.price ? (buy(o.usd, o.price), false) : true));
        const pl = add ? plan(days, feats, i, p) : null;
        if (pl) {
          buy(cash * (full ? pl.base + pl.value : pl.value + 0.03), p);
          orders = pl.layers.map((l) => ({ price: l.price, usd: cash * pl.inLayers * l.weight }));
        }
        // Bonus koreksi sekali sebulan, hanya dari cash yang tidak terikat order.
        if (full && !dipUsed && isDip(days, i, p)) {
          buy((cash - orders.reduce((s, o) => s + o.usd, 0)) * 0.15, p);
          dipUsed = true;
        }
      }
      // Drawdown diukur pada nilai per dolar setoran agar setoran baru tidak menutupi kerugian.
      const ratio = paid ? (cash + btc * p) / paid : 1;
      peak = Math.max(peak, ratio);
      mdd = Math.max(mdd, 1 - ratio / peak);
    }
    const value = cash + btc * days[end].p;
    let lo = -0.99, hi = 10;
    for (let k = 0; k < 80; k++) {
      const r = (lo + hi) / 2;
      const npv = flows.reduce((s, [t, a]) => s + a * (1 + r) ** ((days[end].t - t) / 31557600), value);
      if (npv > 0) lo = r; else hi = r;
    }
    return { name, btc, avg: btc ? used / btc : 0, used, cash, value, xirr: lo, cagr: (value / paid) ** (1 / years) - 1, mdd };
  });
}
