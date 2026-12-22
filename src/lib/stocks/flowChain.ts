/**
 * Aliran dana ala on-chain: setiap lonjakan arus asing, penyerapan barang, dan transaksi blok dibaca sebagai "event" di feed.
 * Dari data NYATA ringkasan harian IDX (bukan data broker per saham; itu tidak tersedia gratis). Nilai asing = lot bersih x harga penutupan (perkiraan).
 */
export interface DRow { code: string; prev: number; close: number; volume: number; value: number; freq: number; fBuy: number; fSell: number }
export interface DDay { date: string; rows: DRow[] }
export type EvKind = "ASING MASUK" | "ASING KELUAR" | "PENYERAPAN" | "TRANSAKSI BLOK";
export interface FlowEvent { date: string; code: string; kind: EvKind; value: number; ret: number; note: string }
export interface Wallet { code: string; net: number; inDays: number; outDays: number; events: number; daily: { d: string; v: number }[]; streak: number }
export interface Dot { kind: "selaras" | "berlawanan" | "info"; text: string; source: string }
export interface ChainOut {
  dates: string[]; events: FlowEvent[]; inflow: Wallet[]; outflow: Wallet[]; market: { d: string; net: number }[]; marketNet: number;
  conclusion: { stance: "masuk" | "keluar" | "seimbang" | "data kurang"; headline: string; detail: string[] };
}
export const MIN_EVENT_VALUE = 5e9;
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };

export function flowChain(days: DDay[], window = 10): ChainOut {
  const ds = [...days].sort((a, b) => a.date.localeCompare(b.date));
  if (ds.length < 5) return { dates: ds.map((d) => d.date), events: [], inflow: [], outflow: [], market: [], marketNet: 0, conclusion: { stance: "data kurang", headline: "Riwayat harian belum cukup (minimal 5 hari).", detail: [] } };
  const recent = ds.slice(-window), hist = new Map<string, DRow[]>();
  for (const d of ds) for (const r of d.rows) { const a = hist.get(r.code) ?? []; a.push(r); hist.set(r.code, a); }
  const events: FlowEvent[] = [], wallets = new Map<string, Wallet>(), market: { d: string; net: number }[] = [];
  for (const d of recent) {
    let mk = 0;
    for (const r of d.rows) {
      if (!(r.volume > 0) || !(r.close > 0)) continue;
      const net = (r.fBuy - r.fSell) * r.close; mk += net;
      const w = wallets.get(r.code) ?? { code: r.code, net: 0, inDays: 0, outDays: 0, events: 0, daily: [], streak: 0 };
      w.net += net; w.daily.push({ d: d.date, v: net }); if (net > 0) w.inDays++; else if (net < 0) w.outDays++; wallets.set(r.code, w);
      const ret = r.prev > 0 ? r.close / r.prev - 1 : 0, h = hist.get(r.code)!, idx = h.indexOf(r), base = h.slice(Math.max(0, idx - 20), idx);
      if (r.value < MIN_EVENT_VALUE) continue;
      const sh = (r.fBuy - r.fSell) / r.volume;
      if (sh >= 0.08 && net >= 2e9) events.push({ date: d.date, code: r.code, kind: "ASING MASUK", value: net, ret, note: `asing beli bersih ${(sh * 100).toFixed(0)}% dari volume hari itu` });
      else if (sh <= -0.08 && net <= -2e9) events.push({ date: d.date, code: r.code, kind: "ASING KELUAR", value: net, ret, note: `asing jual bersih ${(Math.abs(sh) * 100).toFixed(0)}% dari volume hari itu` });
      const av = base.length >= 10 ? base.reduce((s, x) => s + x.volume, 0) / base.length : NaN;
      if (av > 0 && r.volume > 1.8 * av && Math.abs(ret) < 0.01) events.push({ date: d.date, code: r.code, kind: "PENYERAPAN", value: r.value, ret, note: `volume ${(r.volume / av).toFixed(1)}x rata-rata tapi harga nyaris diam` });
      const sz = r.freq > 0 ? r.value / r.freq : NaN, bs = med(base.filter((x) => x.freq > 0).map((x) => x.value / x.freq));
      if (sz > 0 && bs > 0 && sz > 3 * bs) events.push({ date: d.date, code: r.code, kind: "TRANSAKSI BLOK", value: r.value, ret, note: `rata-rata ukuran transaksi ${(sz / bs).toFixed(1)}x biasanya` });
    }
    market.push({ d: d.date, net: mk });
  }
  for (const w of wallets.values()) { let s = 0; for (let i = w.daily.length - 1; i >= 0; i--) { const v = w.daily[i].v; if (i === w.daily.length - 1 && v === 0) break; if (Math.sign(v) !== Math.sign(w.daily[w.daily.length - 1].v) || v === 0) break; s++; } w.streak = s * Math.sign(w.daily[w.daily.length - 1]?.v ?? 0); w.events = events.filter((e) => e.code === w.code).length; }
  const all = [...wallets.values()].filter((w) => (hist.get(w.code)!.slice(-5).reduce((s, r) => s + r.value, 0) / 5) >= MIN_EVENT_VALUE);
  const inflow = all.filter((w) => w.net > 0).sort((a, b) => b.net - a.net).slice(0, 15), outflow = all.filter((w) => w.net < 0).sort((a, b) => a.net - b.net).slice(0, 15);
  const marketNet = market.reduce((s, m) => s + m.net, 0), inD = market.filter((m) => m.net > 0).length;
  const ev = (k: EvKind) => events.filter((e) => e.kind === k).length;
  const stance = marketNet > 0 && inD >= Math.ceil(market.length * 0.6) ? "masuk" : marketNet < 0 && market.length - inD >= Math.ceil(market.length * 0.6) ? "keluar" : "seimbang";
  const rp = (v: number) => `Rp${(Math.abs(v) / 1e9).toFixed(0)} M`;
  return {
    dates: recent.map((d) => d.date), events: events.sort((a, b) => b.date.localeCompare(a.date) || Math.abs(b.value) - Math.abs(a.value)).slice(0, 80), inflow, outflow, market, marketNet,
    conclusion: { stance, headline: stance === "masuk" ? `Dana asing cenderung masuk: bersih sekitar ${rp(marketNet)} dalam ${market.length} hari.` : stance === "keluar" ? `Dana asing cenderung keluar: bersih sekitar ${rp(marketNet)} dalam ${market.length} hari.` : `Arus asing seimbang: bersih ${marketNet >= 0 ? "+" : "-"}${rp(marketNet)} dalam ${market.length} hari, tanpa arah dominan.`,
      detail: [`Hari arus masuk ${inD} dari ${market.length} hari.`, `Event: ${ev("ASING MASUK")} asing masuk, ${ev("ASING KELUAR")} asing keluar, ${ev("PENYERAPAN")} penyerapan, ${ev("TRANSAKSI BLOK")} transaksi blok.`, "Nilai asing adalah perkiraan (lot bersih x harga penutupan), bukan nilai transaksi resmi."] },
  };
}
