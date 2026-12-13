/**
 * Klasifikasi transaksi wallet dan PnL. Murni (tanpa I/O) supaya bisa diuji.
 *
 * Prinsip validitas:
 * - "Swap" hanya bila dalam SATU transaksi wallet mengirim satu aset dan menerima aset lain.
 *   Transfer satu arah (masuk/keluar saja) TIDAK dihitung beli/jual (bisa pindah antar-wallet sendiri).
 * - Harga historis tidak tersedia dari sumber gratis. Nilai USD pada saat trade hanya dipakai bila lawan
 *   swap-nya stablecoin (nilainya pasti). Swap berkuotasi aset non-stable tetap dihitung sebagai swap
 *   tetapi TIDAK masuk PnL.
 */

export interface Leg { token: string; symbol: string; amount: number }
export interface TxLegs {
  hash: string;
  t: number;
  /** aset yang keluar dari wallet dan yang masuk, per transaksi (native memakai token "native") */
  out: Leg[];
  in: Leg[];
  counterparty: string | null;
}

export type TxClass = "swap" | "stable_swap" | "transfer_in" | "transfer_out" | "none";

export const STABLE_ADDR = new Set([
  "0xdac17f958d2ee523a2206206994597c13d831ec7", "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48", "0x6b175474e89094c44da98b954eedeac495271d0f",
  "0xc5f0f7b66764f6ec8c8dff7ba683102295e16409", "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", "0xd9aa594899ec0b9f6e6b0e8a5a1e2fa2a0a7b6b3",
  "0xaf88d065e77c8cc2239327c5edb3a432268e5831", "0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9", "0xff970a61a04b1ca14834a43f5de4533ebddb5cc8",
  "0x0b2c639c533813f4aa9d7837caf62653d097ff85", "0x94b008aa00579c1307b0ef2c499ad98a8ce58e58", "0x3c499c542cef5e3811e1192ce70d8cc03d5c3359",
  "0xc2132d05d31c914a87c6611c10748aeb04b58e8f", "0x2791bca1f2de4661ed88a30c99a7a9449aa84174",
]);
const STABLE_SYM = new Set(["USDT", "USDC", "DAI", "USDC.E", "FDUSD", "USDBC", "BUSD", "TUSD", "PYUSD", "USDS", "LUSD", "FRAX"]);

/** Stablecoin bila alamatnya dikenal, atau simbolnya stablecoin DAN harga pasarnya ≈ 1 (menolak token tiruan). */
export function isStable(token: string, symbol: string, rate: number | null): boolean {
  if (STABLE_ADDR.has(token.toLowerCase())) return true;
  return STABLE_SYM.has(symbol.toUpperCase()) && rate != null && rate > 0.98 && rate < 1.02;
}

const sumBy = (legs: Leg[]) => {
  const m = new Map<string, { symbol: string; amount: number }>();
  for (const l of legs) { const c = m.get(l.token) ?? { symbol: l.symbol, amount: 0 }; c.amount += l.amount; m.set(l.token, c); }
  return m;
};

/** Saldo bersih per aset dalam satu transaksi: positif = diterima, negatif = dikirim. */
export function netLegs(tx: TxLegs): Map<string, { symbol: string; net: number }> {
  const net = new Map<string, { symbol: string; net: number }>();
  for (const [k, v] of sumBy(tx.in)) net.set(k, { symbol: v.symbol, net: v.amount });
  for (const [k, v] of sumBy(tx.out)) { const c = net.get(k) ?? { symbol: v.symbol, net: 0 }; c.net -= v.amount; net.set(k, c); }
  for (const [k, v] of net) if (Math.abs(v.net) < 1e-12) net.delete(k);
  return net;
}

export interface Trade { t: number; hash: string; token: string; symbol: string; side: "buy" | "sell"; qty: number; usd: number }

export interface Classified {
  hash: string;
  t: number;
  kind: TxClass;
  counterparty: string | null;
  trade: Trade | null;
  /** swap yang tidak bisa dinilai USD secara pasti (kuotasi non-stable / multi-aset) */
  unpriced: boolean;
  summary: string;
}

export function classify(tx: TxLegs, rateOf: (token: string) => number | null): Classified {
  const net = netLegs(tx);
  const rows = [...net.entries()].map(([token, v]) => ({ token, ...v, stable: isStable(token, v.symbol, rateOf(token)) }));
  const gained = rows.filter((r) => r.net > 0), spent = rows.filter((r) => r.net < 0);
  const base = { hash: tx.hash, t: tx.t, counterparty: tx.counterparty };
  if (!gained.length && !spent.length) return { ...base, kind: "none", trade: null, unpriced: false, summary: "tanpa perubahan saldo" };
  if (!gained.length || !spent.length) {
    const kind = gained.length ? "transfer_in" : "transfer_out";
    const list = (gained.length ? gained : spent).map((r) => `${Math.abs(r.net).toLocaleString("en-US", { maximumFractionDigits: 4 })} ${r.symbol}`).join(", ");
    return { ...base, kind, trade: null, unpriced: false, summary: `${kind === "transfer_in" ? "Terima" : "Kirim"} ${list} (transfer, bukan beli/jual)` };
  }
  // Ada aset keluar DAN masuk dalam satu transaksi: swap.
  const sg = gained.filter((r) => r.stable), ss = spent.filter((r) => r.stable);
  const ng = gained.filter((r) => !r.stable), ns = spent.filter((r) => !r.stable);
  if (!ng.length && !ns.length) return { ...base, kind: "stable_swap", trade: null, unpriced: false, summary: "Swap antar-stablecoin" };
  // Simbol mirip stablecoin yang tidak terverifikasi (alamat tak dikenal / harga ≠ 1): jangan dinilai.
  const lookalike = [...ng, ...ns].some((r) => STABLE_SYM.has(r.symbol.toUpperCase()));
  if (lookalike) return { ...base, kind: "swap", trade: null, unpriced: true, summary: `Swap ${spent.map((r) => r.symbol).join("+")} → ${gained.map((r) => r.symbol).join("+")} (token bersimbol stablecoin yang tidak terverifikasi: tidak masuk PnL)` };
  if (ng.length === 1 && !ns.length && ss.length) {
    const usd = ss.reduce((s, r) => s - r.net, 0);
    const q = ng[0];
    return { ...base, kind: "swap", unpriced: false, summary: `Beli ${q.net.toLocaleString("en-US", { maximumFractionDigits: 4 })} ${q.symbol} seharga $${usd.toFixed(0)}`, trade: { t: tx.t, hash: tx.hash, token: q.token, symbol: q.symbol, side: "buy", qty: q.net, usd } };
  }
  if (ns.length === 1 && !ng.length && sg.length) {
    const usd = sg.reduce((s, r) => s + r.net, 0);
    const q = ns[0];
    return { ...base, kind: "swap", unpriced: false, summary: `Jual ${(-q.net).toLocaleString("en-US", { maximumFractionDigits: 4 })} ${q.symbol} senilai $${usd.toFixed(0)}`, trade: { t: tx.t, hash: tx.hash, token: q.token, symbol: q.symbol, side: "sell", qty: -q.net, usd } };
  }
  const desc = `${spent.map((r) => r.symbol).join("+")} → ${gained.map((r) => r.symbol).join("+")}`;
  return { ...base, kind: "swap", trade: null, unpriced: true, summary: `Swap ${desc} (harga historis aset non-stable tidak tersedia: tidak masuk PnL)` };
}

export interface TokenPnl {
  token: string;
  symbol: string;
  buys: number;
  sells: number;
  boughtUsd: number;
  soldUsd: number;
  /** harga beli rata-rata seluruh pembelian (USD per token) */
  avgBuy: number | null;
  /** harga rata-rata (cost basis) untuk sisa posisi yang terlacak */
  avgCost: number | null;
  trackedQty: number;
  realized: number;
  unrealized: number | null;
  wins: number;
  losses: number;
  firstBuyAt: number | null;
  lastTradeAt: number;
  /** pembelian bersih (qty) 7 hari dan 30 hari terakhir dari swap terlacak */
  net7d: number;
  net30d: number;
  phase: "akumulasi" | "distribusi" | "netral";
  /** penjualan melebihi persediaan terlacak (token datang dari transfer): tidak dihitung ke PnL */
  untrackedSellUsd: number;
}

export interface WalletPnl {
  tokens: TokenPnl[];
  realized: number;
  unrealized: number;
  invested: number;
  roi: number | null;
  winRate: number | null;
  sells: number;
  tradeCount: number;
}

export function computePnl(trades: Trade[], held: Map<string, { qty: number; rate: number | null }>, now = Date.now()): WalletPnl {
  const by = new Map<string, TokenPnl & { qty: number; cost: number; buyQty: number }>();
  for (const tr of [...trades].sort((a, b) => a.t - b.t)) {
    const x = by.get(tr.token) ?? { token: tr.token, symbol: tr.symbol, buys: 0, sells: 0, boughtUsd: 0, soldUsd: 0, avgBuy: null, avgCost: null, trackedQty: 0, realized: 0, unrealized: null, wins: 0, losses: 0, firstBuyAt: null, lastTradeAt: 0, net7d: 0, net30d: 0, phase: "netral" as const, untrackedSellUsd: 0, qty: 0, cost: 0, buyQty: 0 };
    x.lastTradeAt = tr.t;
    const age = now - tr.t;
    const sign = tr.side === "buy" ? 1 : -1;
    if (age <= 7 * 86400_000) x.net7d += sign * tr.qty;
    if (age <= 30 * 86400_000) x.net30d += sign * tr.qty;
    if (tr.side === "buy") {
      x.buys++; x.boughtUsd += tr.usd; x.qty += tr.qty; x.cost += tr.usd; x.buyQty += tr.qty;
      x.firstBuyAt ??= tr.t;
    } else {
      x.sells++; x.soldUsd += tr.usd;
      const tracked = Math.min(tr.qty, x.qty);
      if (tracked <= 0) { x.untrackedSellUsd += tr.usd; }
      else {
        const part = tr.usd * (tracked / tr.qty), avg = x.cost / x.qty, basis = avg * tracked, gain = part - basis;
        x.realized += gain; x.cost -= basis; x.qty -= tracked;
        if (gain > 0) x.wins++; else x.losses++;
        if (tracked < tr.qty) x.untrackedSellUsd += tr.usd - part;
      }
    }
    by.set(tr.token, x);
  }
  const tokens: TokenPnl[] = [];
  for (const x of by.values()) {
    const h = held.get(x.token);
    // Sisa posisi yang dinilai dibatasi saldo aktual: token yang sudah dipindah keluar tidak ikut dinilai.
    const qty = h ? Math.min(x.qty, h.qty) : x.qty;
    const avgCost = x.qty > 0 ? x.cost / x.qty : null;
    const unrealized = h?.rate != null && avgCost != null && qty > 0 ? (h.rate - avgCost) * qty : x.qty <= 1e-12 ? 0 : null;
    const base = Math.max(1e-12, x.buyQty);
    const phase: TokenPnl["phase"] = x.net7d > 0.02 * base ? "akumulasi" : x.net7d < -0.02 * base ? "distribusi" : "netral";
    tokens.push({ token: x.token, symbol: x.symbol, buys: x.buys, sells: x.sells, boughtUsd: x.boughtUsd, soldUsd: x.soldUsd, avgBuy: x.buyQty > 0 ? x.boughtUsd / x.buyQty : null, avgCost, trackedQty: qty, realized: x.realized, unrealized, wins: x.wins, losses: x.losses, firstBuyAt: x.firstBuyAt, lastTradeAt: x.lastTradeAt, net7d: x.net7d, net30d: x.net30d, phase, untrackedSellUsd: x.untrackedSellUsd });
  }
  tokens.sort((a, b) => b.boughtUsd - a.boughtUsd);
  const realized = tokens.reduce((s, t) => s + t.realized, 0);
  const unrealized = tokens.reduce((s, t) => s + (t.unrealized ?? 0), 0);
  const invested = tokens.reduce((s, t) => s + t.boughtUsd, 0);
  const wins = tokens.reduce((s, t) => s + t.wins, 0), closed = wins + tokens.reduce((s, t) => s + t.losses, 0);
  return { tokens, realized, unrealized, invested, roi: invested > 0 ? (realized + unrealized) / invested : null, winRate: closed ? wins / closed : null, sells: closed, tradeCount: trades.length };
}

/** Penilaian pola profit dari riwayat yang TERSEDIA. Bukan klaim identitas; sampel kecil diberi label jelas. */
export function walletVerdict(p: WalletPnl): { label: string; level: "kuat" | "indikatif" | "belum-cukup" | "negatif"; reason: string } {
  if (p.sells < 5) return { label: "Belum cukup data", level: "belum-cukup", reason: `Hanya ${p.sells} penjualan terlacak berkuotasi stablecoin (minimal 5 untuk penilaian awal).` };
  const wr = p.winRate ?? 0, net = p.realized + p.unrealized;
  if (net <= 0 || wr < 0.45) return { label: "Tidak menunjukkan pola profit", level: "negatif", reason: `Win rate ${(wr * 100).toFixed(0)}% dari ${p.sells} penjualan, PnL total $${net.toFixed(0)}.` };
  if (p.sells >= 20 && wr >= 0.55 && p.realized > 0) return { label: "Pola profit konsisten (riwayat tersedia)", level: "kuat", reason: `Win rate ${(wr * 100).toFixed(0)}% dari ${p.sells} penjualan dengan realized PnL positif.` };
  return { label: "Condong profit, sampel masih kecil", level: "indikatif", reason: `Win rate ${(wr * 100).toFixed(0)}% dari ${p.sells} penjualan; belum cukup untuk menyimpulkan konsistensi.` };
}
