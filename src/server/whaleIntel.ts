import { labelOf } from "@/lib/labels";
import { classify, computePnl, walletVerdict, type Classified, type Leg, type TxLegs } from "@/lib/walletPnl";
import { SCOUTS, scout, tagsOf, units, type ScoutAddress, type ScoutToken, type ScoutTx } from "./blockscout";
import { cached, getJson } from "./cache";
import { ensureWhaleWatcher, whaleSnapshot, type WhaleEvent, type WhalePosition } from "./whales";

const DAY = 86400_000;
const CEX_RE = /binance|coinbase|kraken|okx|okex|bybit|kucoin|bitfinex|huobi|htx|gate\.io|bitget|mexc|crypto\.com|gemini|bitstamp|upbit|bithumb|exchange/i;

/* ======================================================================
 * 1. WALLET TRACKER (EVM via Blockscout)
 * ====================================================================== */

interface Page<T> { items: T[]; next_page_params: Record<string, string | number> | null }
interface ScoutTransfer {
  transaction_hash: string;
  timestamp: string;
  from: { hash: string };
  to: { hash: string };
  token: { address_hash: string; symbol: string | null; decimals: string | null; exchange_rate: string | null; type: string };
  total: { value?: string; decimals?: string | null } | null;
}
interface ScoutInternal { transaction_hash: string; timestamp: string; from: { hash: string } | null; to: { hash: string } | null; value: string; success?: boolean | null }

async function pages<T>(host: string, path: string, max: number): Promise<{ items: T[]; truncated: boolean }> {
  const items: T[] = [];
  let q = "";
  for (let i = 0; i < max; i++) {
    const sep = path.includes("?") ? "&" : "?";
    const page = await scout<Page<T>>(host, `${path}${q ? sep + q : ""}`);
    items.push(...page.items);
    if (!page.next_page_params) return { items, truncated: false };
    q = new URLSearchParams(Object.entries(page.next_page_params).map(([k, v]) => [k, String(v)])).toString();
  }
  return { items, truncated: true };
}

export interface WalletRow {
  hash: string;
  t: number;
  kind: Classified["kind"];
  summary: string;
  usd: number | null;
  /** nilai pada harga sekarang (bukan harga saat transaksi) untuk transfer; null bila tak diketahui */
  usdIsNow: boolean;
  counterparty: string | null;
  counterpartyLabel: string | null;
  toCex: boolean;
  fromCex: boolean;
}

export async function walletReport(addressIn: string, chainId: string) {
  const chain = SCOUTS.find((c) => c.id === chainId) ?? SCOUTS[0];
  const address = addressIn.toLowerCase();
  const [info, holdingsRes, xferRes, txRes, intRes] = await Promise.allSettled([
    scout<ScoutAddress>(chain.host, `/addresses/${address}`),
    pages<ScoutToken>(chain.host, `/addresses/${address}/tokens?type=ERC-20`, 2),
    pages<ScoutTransfer>(chain.host, `/addresses/${address}/token-transfers?type=ERC-20`, 5),
    pages<ScoutTx>(chain.host, `/addresses/${address}/transactions`, 3),
    pages<ScoutInternal>(chain.host, `/addresses/${address}/internal-transactions`, 2),
  ]);
  if (xferRes.status === "rejected" && txRes.status === "rejected") throw new Error(`Blockscout ${chain.name} tidak menjawab: ${xferRes.reason instanceof Error ? xferRes.reason.message : "gagal"}`);

  const ok = <T,>(r: PromiseSettledResult<T>) => (r.status === "fulfilled" ? r.value : null);
  const meta = ok(info), holdings = ok(holdingsRes)?.items ?? [], xfers = ok(xferRes), txs = ok(txRes), ints = ok(intRes);
  const nativeRate = meta?.exchange_rate ? Number(meta.exchange_rate) : null;

  // ---- saldo & portofolio
  const rate = new Map<string, number | null>();
  const held = new Map<string, { qty: number; rate: number | null }>();
  const hold = holdings
    .filter((h) => h.token.type === "ERC-20")
    .map((h) => {
      const amount = units(h.value, h.token.decimals);
      const r = h.token.exchange_rate ? Number(h.token.exchange_rate) : null;
      const key = h.token.address_hash.toLowerCase();
      rate.set(key, r);
      held.set(key, { qty: amount, rate: r });
      return { token: key, symbol: h.token.symbol ?? "?", amount, usd: r != null ? amount * r : null };
    });
  const nativeAmt = units(meta?.coin_balance, 18);
  held.set("native", { qty: nativeAmt, rate: nativeRate });
  rate.set("native", nativeRate);
  const portfolioRows = [{ token: "native", symbol: chain.native, amount: nativeAmt, usd: nativeRate != null ? nativeAmt * nativeRate : null }, ...hold]
    .filter((r) => r.amount > 0)
    .sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1));
  const totalUsd = portfolioRows.reduce((s, r) => s + (r.usd ?? 0), 0);

  // ---- bangun leg per transaksi
  const byHash = new Map<string, TxLegs & { peers: string[] }>();
  const get = (hash: string, ts: string): TxLegs & { peers: string[] } => {
    let x = byHash.get(hash);
    if (!x) { x = { hash, t: Date.parse(ts), out: [], in: [], counterparty: null, peers: [] }; byHash.set(hash, x); }
    return x;
  };
  for (const t of xfers?.items ?? []) {
    const key = t.token.address_hash.toLowerCase();
    if (t.token.exchange_rate && !rate.has(key)) rate.set(key, Number(t.token.exchange_rate));
    const leg: Leg = { token: key, symbol: t.token.symbol ?? "?", amount: units(t.total?.value, t.total?.decimals ?? t.token.decimals) };
    if (!(leg.amount > 0)) continue;
    const x = get(t.transaction_hash, t.timestamp);
    if (t.from.hash.toLowerCase() === address) { x.out.push(leg); x.peers.push(t.to.hash); }
    else if (t.to.hash.toLowerCase() === address) { x.in.push(leg); x.peers.push(t.from.hash); }
  }
  const txMeta = new Map<string, ScoutTx>();
  for (const t of txs?.items ?? []) {
    txMeta.set(t.hash, t);
    const v = units(t.value, 18);
    if (t.from.hash.toLowerCase() === address && v > 0 && t.status === "ok") {
      const x = get(t.hash, t.timestamp);
      x.out.push({ token: "native", symbol: chain.native, amount: v });
      if (t.to) x.peers.push(t.to.hash);
    } else if (byHash.has(t.hash) && t.to) byHash.get(t.hash)!.peers.push(t.to.hash);
  }
  for (const t of ints?.items ?? []) {
    if (t.success === false || t.to?.hash.toLowerCase() !== address) continue;
    const v = units(t.value, 18);
    if (v > 0) { const x = get(t.transaction_hash, t.timestamp); x.in.push({ token: "native", symbol: chain.native, amount: v }); if (t.from) x.peers.push(t.from.hash); }
  }

  const rateOf = (t: string) => rate.get(t) ?? null;
  const legsList = [...byHash.values()].filter((x) => Number.isFinite(x.t)).sort((a, b) => b.t - a.t);
  const classified: Classified[] = legsList.map((x) => {
    const peer = x.peers.find((p) => p.toLowerCase() !== address) ?? null;
    return classify({ ...x, counterparty: peer }, rateOf);
  });

  // ---- PnL hanya dari swap berkuotasi stablecoin
  const pnl = computePnl(classified.flatMap((c) => (c.trade ? [c.trade] : [])), held);
  const verdict = walletVerdict(pnl);

  // ---- riwayat + lawan transaksi
  const lbl = (a: string | null) => (a ? (labelOf(a)?.name ?? null) : null);
  const valueNow = (x: TxLegs) => [...x.in, ...x.out].reduce((s, l) => s + (rateOf(l.token) != null ? l.amount * (rateOf(l.token) as number) : 0), 0);
  const legMap = new Map(legsList.map((x) => [x.hash, x]));
  const history: WalletRow[] = classified.slice(0, 80).map((c) => {
    const l = c.counterparty ? labelOf(c.counterparty) : null;
    const base = legMap.get(c.hash)!;
    const isTrade = !!c.trade;
    const usdNow = valueNow(base) / (c.kind === "swap" ? 2 : 1);
    return {
      hash: c.hash, t: c.t, kind: c.kind, summary: c.summary,
      usd: isTrade ? c.trade!.usd : usdNow > 0 ? usdNow : null, usdIsNow: !isTrade,
      counterparty: c.counterparty, counterpartyLabel: l?.name ?? null,
      toCex: c.kind === "transfer_out" && l?.kind === "cex", fromCex: c.kind === "transfer_in" && l?.kind === "cex",
    };
  });
  const peers = new Map<string, { n: number; inN: number; outN: number; usd: number }>();
  for (const c of classified) {
    if (!c.counterparty || (c.kind !== "transfer_in" && c.kind !== "transfer_out")) continue;
    const p = peers.get(c.counterparty.toLowerCase()) ?? { n: 0, inN: 0, outN: 0, usd: 0 };
    p.n++; if (c.kind === "transfer_in") p.inN++; else p.outN++;
    p.usd += valueNow(legMap.get(c.hash)!);
    peers.set(c.counterparty.toLowerCase(), p);
  }
  const counterparties = [...peers.entries()].map(([a, v]) => ({ address: a, label: lbl(a), ...v })).sort((a, b) => b.usd - a.usd).slice(0, 12);

  // ---- dormant: jeda aktivitas terakhir
  const times = [...new Set([...(txs?.items ?? []).map((t) => Date.parse(t.timestamp)), ...legsList.map((x) => x.t)])].filter(Number.isFinite).sort((a, b) => b - a);
  const gapDays = times.length >= 2 ? (times[0] - times[1]) / DAY : null;
  const dormancy = gapDays != null && gapDays >= 90 ? { gapDays: Math.round(gapDays), lastAt: times[0], note: `Aktif kembali setelah ${Math.round(gapDays)} hari tanpa aktivitas.` } : null;

  // ---- early buyer (best effort)
  const early: { symbol: string; hoursAfterLaunch: number }[] = [];
  const top = pnl.tokens.filter((t) => t.firstBuyAt && t.token !== "native").slice(0, 3);
  await Promise.allSettled(top.map(async (tk) => {
    const c = await scout<ScoutAddress & { creation_transaction_hash?: string | null }>(chain.host, `/addresses/${tk.token}`);
    if (!c.creation_transaction_hash) return;
    const ctx = await scout<ScoutTx>(chain.host, `/transactions/${c.creation_transaction_hash}`);
    const h = (tk.firstBuyAt! - Date.parse(ctx.timestamp)) / 3600_000;
    if (h >= 0 && h <= 72) early.push({ symbol: tk.symbol, hoursAfterLaunch: Math.round(h) });
  }));

  const priced = classified.filter((c) => c.trade).length, unpriced = classified.filter((c) => c.unpriced).length;
  const oldest = times.length ? times[times.length - 1] : null;
  return {
    address, chain: chain.id, chainName: chain.name, explorer: `${chain.explorer}/address/${address}`, txBase: `${chain.explorer}/tx/`,
    labels: [...(labelOf(address) ? [labelOf(address)!.name] : []), ...tagsOf(meta?.metadata)],
    ens: meta?.ens_domain_name ?? null, isContract: !!meta?.is_contract,
    portfolio: { totalUsd, rows: portfolioRows.slice(0, 25).map((r) => ({ ...r, pct: r.usd != null && totalUsd ? r.usd / totalUsd : null })) },
    pnl, verdict, history, counterparties, dormancy, early,
    counts: { swaps: classified.filter((c) => c.kind === "swap" || c.kind === "stable_swap").length, transfersIn: classified.filter((c) => c.kind === "transfer_in").length, transfersOut: classified.filter((c) => c.kind === "transfer_out").length, toCex: history.filter((h) => h.toCex).length, fromCex: history.filter((h) => h.fromCex).length },
    coverage: { pricedSwaps: priced, unpricedSwaps: unpriced, transactions: legsList.length, oldestAt: oldest, truncated: !!(xfers?.truncated || txs?.truncated), partial: [xferRes, txRes, intRes, holdingsRes].some((r) => r.status === "rejected") },
    source: `Blockscout ${chain.name} (data on-chain publik)`,
    freshness: "tertunda: cache 3 menit; riwayat dibatasi halaman terbaru",
  };
}
export type WalletReport = Awaited<ReturnType<typeof walletReport>>;

/* ======================================================================
 * 2. DISTRIBUSI HOLDER TOKEN
 * ====================================================================== */

const holderSnaps = new Map<string, { at: number; top10: number; top1: number }>();

export async function holderReport(tokenIn: string, chainId: string) {
  const chain = SCOUTS.find((c) => c.id === chainId) ?? SCOUTS[0];
  const token = tokenIn.toLowerCase();
  const [info, holders] = await Promise.all([
    scout<{ name: string | null; symbol: string | null; decimals: string | null; total_supply: string | null; holders_count?: string | null; exchange_rate: string | null; type: string }>(chain.host, `/tokens/${token}`),
    scout<Page<{ address: { hash: string; name: string | null; is_contract: boolean; ens_domain_name: string | null; metadata?: ScoutAddress["metadata"] }; value: string }>>(chain.host, `/tokens/${token}/holders`),
  ]);
  const supply = units(info.total_supply, info.decimals);
  const rows = holders.items.map((h) => {
    const amount = units(h.value, info.decimals);
    const tags = tagsOf(h.address.metadata);
    const known = labelOf(h.address.hash);
    const label = known?.name ?? tags[0] ?? h.address.name ?? h.address.ens_domain_name ?? null;
    const kind = known?.kind ?? (label && CEX_RE.test(label) ? "cex" : h.address.is_contract ? "contract" : "wallet");
    return { address: h.address.hash, label, kind, amount, share: supply > 0 ? amount / supply : 0, usd: info.exchange_rate ? amount * Number(info.exchange_rate) : null };
  });
  const sum = (n: number) => rows.slice(0, n).reduce((s, r) => s + r.share, 0);
  const top10 = sum(10), top1 = rows[0]?.share ?? 0;
  const key = `${chain.id}:${token}`;
  const prev = holderSnaps.get(key);
  const delta = prev && Date.now() - prev.at >= 30 * 60_000 ? { sinceMs: Date.now() - prev.at, top10: top10 - prev.top10, top1: top1 - prev.top1 } : null;
  if (!prev || Date.now() - prev.at >= 30 * 60_000) holderSnaps.set(key, { at: Date.now(), top10, top1 });
  const nonContract = rows.filter((r) => r.kind === "wallet");
  return {
    token, chain: chain.id, chainName: chain.name, name: info.name, symbol: info.symbol, holdersCount: info.holders_count ? Number(info.holders_count) : null,
    supply, price: info.exchange_rate ? Number(info.exchange_rate) : null,
    concentration: { top1, top5: sum(5), top10, top25: sum(25), top50: sum(50), nonContractTop10: nonContract.slice(0, 10).reduce((s, r) => s + r.share, 0) },
    rows: rows.slice(0, 50), delta,
    note: "Top holder termasuk kontrak (pool likuiditas, bridge, staking) dan alamat bursa; itu bukan 'whale' yang bisa menjual bebas. Cek kolom jenis.",
    source: `Blockscout ${chain.name}`,
    freshness: "tertunda (cache 2 menit). Perubahan konsentrasi hanya tersedia bila ada snapshot pembanding ≥ 30 menit di server ini.",
  };
}

/* ======================================================================
 * 3. SMART MONEY (Hyperliquid) + PELACAK AKUMULASI/DISTRIBUSI + ARUS EXCHANGE
 * ====================================================================== */

interface HlRow { ethAddress: string; accountValue: string; displayName?: string | null; windowPerformances?: [string, { pnl: string; roi: string; vlm: string }][] }
interface HlFill { coin: string; closedPnl: string; dir: string; time: number; px: string; sz: string }
const perf = (r: HlRow, w: string) => { const x = r.windowPerformances?.find((p) => p[0] === w)?.[1]; return x ? { pnl: Number(x.pnl), roi: Number(x.roi), vlm: Number(x.vlm) } : null; };

async function hlFillStats(address: string) {
  const res = await fetch("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "userFills", user: address }), cache: "no-store", signal: AbortSignal.timeout(12_000) });
  if (!res.ok) throw new Error(`Hyperliquid ${res.status}`);
  const fills = (await res.json()) as HlFill[];
  const closes = fills.filter((f) => Number(f.closedPnl) !== 0);
  const wins = closes.filter((f) => Number(f.closedPnl) > 0);
  const pnl = closes.reduce((s, f) => s + Number(f.closedPnl), 0);
  const gw = wins.reduce((s, f) => s + Number(f.closedPnl), 0), gl = closes.filter((f) => Number(f.closedPnl) < 0).reduce((s, f) => s - Number(f.closedPnl), 0);
  return { fills: fills.length, closes: closes.length, winRate: closes.length ? wins.length / closes.length : null, closedPnl: pnl, profitFactor: gl > 0 ? gw / gl : null, since: fills.length ? Math.min(...fills.map((f) => f.time)) : null };
}

export async function smartMoneyBoard() {
  const lb = await cached("whales:hl-lb", 3600_000, () => getJson<{ leaderboardRows: HlRow[] }>("https://stats-data.hyperliquid.xyz/Mainnet/leaderboard"));
  const rows = lb.value.leaderboardRows.filter((r) => Number(r.accountValue) >= 1e6).map((r) => {
    const d = perf(r, "day"), w = perf(r, "week"), m = perf(r, "month"), a = perf(r, "allTime");
    return { address: r.ethAddress, name: r.displayName ?? null, accountValue: Number(r.accountValue), day: d, week: w, month: m, allTime: a, consistent: !!(w && m && a && w.pnl > 0 && m.pnl > 0 && a.pnl > 0) };
  });
  const ranked = rows.filter((r) => r.consistent).sort((a, b) => (b.month?.pnl ?? 0) - (a.month?.pnl ?? 0)).slice(0, 25);
  const snap = whaleSnapshot();
  const posBy = new Map<string, WhalePosition[]>();
  for (const p of snap.positions) posBy.set(p.address.toLowerCase(), [...(posBy.get(p.address.toLowerCase()) ?? []), p]);
  const withFills = await Promise.all(ranked.map(async (r, i) => {
    const fills = i < 12 ? await cached(`whales:fills:${r.address}`, 1800_000, () => hlFillStats(r.address)).then((x) => x.value).catch(() => null) : null;
    const pos = posBy.get(r.address.toLowerCase()) ?? [];
    return { ...r, fills, positions: pos.sort((a, b) => b.usd - a.usd).slice(0, 4).map((p) => ({ coin: p.coin, side: p.side, usd: p.usd, pnl: p.pnl, leverage: p.leverage })) };
  }));
  return {
    traders: withFills,
    universe: rows.length,
    source: "Leaderboard & riwayat fill publik Hyperliquid (PnL/ROI dilaporkan bursa; win rate dihitung dari ≤2000 fill terakhir)",
    certainty: "Terverifikasi untuk akun on-venue Hyperliquid. Identitas pemilik tidak diketahui; 'konsisten' = PnL positif di jendela minggu, bulan, dan sepanjang waktu.",
    at: lb.at,
  };
}

const sinceMs = (h: number) => Date.now() - h * 3600_000;

export function coinFlows(hours = 24) {
  const snap = whaleSnapshot();
  const from = sinceMs(hours);
  const ev = snap.events.filter((e) => e.t >= from);
  const coins = new Map<string, { coin: string; addLong: number; cutLong: number; addShort: number; cutShort: number; accWallets: Set<string>; distWallets: Set<string>; buyUsd: number; sellUsd: number; longUsd: number; shortUsd: number; nLong: number; nShort: number }>();
  const c = (k: string) => { let x = coins.get(k); if (!x) { x = { coin: k, addLong: 0, cutLong: 0, addShort: 0, cutShort: 0, accWallets: new Set(), distWallets: new Set(), buyUsd: 0, sellUsd: 0, longUsd: 0, shortUsd: 0, nLong: 0, nShort: 0 }; coins.set(k, x); } return x; };
  for (const e of ev) {
    if (e.kind === "position" && e.action && (e.side === "long" || e.side === "short")) {
      const x = c(e.coin), who = e.address ?? "";
      const inc = e.action === "open" || e.action === "add" || e.action === "flip";
      if (e.side === "long") { if (inc) { x.addLong += e.usd; x.accWallets.add(who); } else { x.cutLong += e.usd; x.distWallets.add(who); } }
      else if (inc) { x.addShort += e.usd; x.distWallets.add(who); } else { x.cutShort += e.usd; x.accWallets.add(who); }
    } else if (e.kind === "trade") { const x = c(e.coin); if (e.side === "buy") x.buyUsd += e.usd; else if (e.side === "sell") x.sellUsd += e.usd; }
  }
  for (const p of snap.positions) { const x = c(p.coin); if (p.side === "long") { x.longUsd += p.usd; x.nLong++; } else { x.shortUsd += p.usd; x.nShort++; } }
  return [...coins.values()].map((x) => {
    const posNet = x.addLong - x.cutLong - (x.addShort - x.cutShort);
    const tradeNet = x.buyUsd - x.sellUsd;
    return { coin: x.coin, posNet, tradeNet, addLong: x.addLong, cutLong: x.cutLong, addShort: x.addShort, cutShort: x.cutShort, accWallets: x.accWallets.size, distWallets: x.distWallets.size, longUsd: x.longUsd, shortUsd: x.shortUsd, nLong: x.nLong, nShort: x.nShort, buyUsd: x.buyUsd, sellUsd: x.sellUsd };
  });
}

export function exchangeFlows() {
  const snap = whaleSnapshot();
  const now = Date.now();
  const windows = [1, 6, 24];
  const assets = new Map<string, { asset: string; w: Record<number, { inUsd: number; outUsd: number }> }>();
  const venues = new Map<string, { cex: string; inUsd: number; outUsd: number }>();
  let internal = 0;
  for (const e of snap.events) {
    if (e.kind !== "onchain" || !e.flow) continue;
    if (e.flow === "internal") { internal += e.usd; continue; }
    if (e.flow !== "cex_in" && e.flow !== "cex_out") continue;
    const a = assets.get(e.coin) ?? { asset: e.coin, w: { 1: { inUsd: 0, outUsd: 0 }, 6: { inUsd: 0, outUsd: 0 }, 24: { inUsd: 0, outUsd: 0 } } };
    for (const h of windows) if (now - e.t <= h * 3600_000) { if (e.flow === "cex_in") a.w[h].inUsd += e.usd; else a.w[h].outUsd += e.usd; }
    assets.set(e.coin, a);
    if (now - e.t <= 24 * 3600_000) { const v = venues.get(e.cex ?? "?") ?? { cex: e.cex ?? "?", inUsd: 0, outUsd: 0 }; if (e.flow === "cex_in") v.inUsd += e.usd; else v.outUsd += e.usd; venues.set(v.cex, v); }
  }
  const coverageMs = snap.startedAt ? now - snap.startedAt : 0;
  return {
    assets: [...assets.values()], venues: [...venues.values()].sort((a, b) => b.inUsd + b.outUsd - (a.inUsd + a.outUsd)), internalUsd: internal,
    coverage: { sinceMs: coverageMs, ticks: snap.ticks, warming: snap.warming, events: snap.events.length },
    note: "Hanya transfer ≥ $2 juta ke/dari alamat bursa yang berlabel di basis label AQUANT CORE (sebagian kecil dari semua dompet bursa). Transfer antar-alamat bursa dikeluarkan dari arus. Window hanya mencakup waktu sejak watcher berjalan di server ini.",
  };
}

/** Event terbesar 24 jam terakhir dengan label alamat; untuk beberapa event teratas label tambahan dicari dari tag Blockscout. */
export async function topMovements(limit = 25) {
  const snap = whaleSnapshot();
  const ev = snap.events.filter((e) => Date.now() - e.t <= 24 * 3600_000).sort((a, b) => b.usd - a.usd).slice(0, limit);
  const eth = SCOUTS[0];
  const tagOf = async (a: string | null | undefined): Promise<string | null> => {
    if (!a) return null;
    const known = labelOf(a);
    if (known) return known.name;
    const r = await cached(`whales:tag:${a.toLowerCase()}`, 24 * 3600_000, async () => {
      const x = await scout<ScoutAddress>(eth.host, `/addresses/${a}`);
      return { tag: tagsOf(x.metadata)[0] ?? x.name ?? x.ens_domain_name ?? null, contract: x.is_contract };
    }).then((v) => v.value).catch(() => null);
    return r?.tag ?? null;
  };
  const out = await Promise.all(ev.map(async (e, i) => {
    const lookup = e.kind === "onchain" && e.venue === "Ethereum" && i < 12;
    const [fromLabel, toLabel] = lookup ? await Promise.all([tagOf(e.from), tagOf(e.to)]) : [e.from ? labelOf(e.from)?.name ?? null : null, e.to ? labelOf(e.to)?.name ?? null : null];
    const toCex = toLabel ? CEX_RE.test(toLabel) : false, fromCex = fromLabel ? CEX_RE.test(fromLabel) : false;
    let dormant: string | null = null;
    const fromAddr = e.from;
    if (lookup && fromAddr && !fromCex) {
      dormant = await cached(`whales:dormant:${fromAddr.toLowerCase()}:${Math.floor(e.t / 3600_000)}`, 3600_000, async () => {
        const p = await scout<Page<ScoutTx>>(eth.host, `/addresses/${fromAddr}/transactions`);
        const before = p.items.map((t) => Date.parse(t.timestamp)).filter((t) => t < e.t - 120_000).sort((a, b) => b - a)[0];
        if (!before) return null;
        const d = (e.t - before) / DAY;
        return d >= 90 ? `Dormant ${Math.round(d)} hari, aktif kembali` : null;
      }).then((v) => v.value).catch(() => null);
    }
    return { ...e, fromLabel, toLabel, labelSource: lookup ? "basis label AQUANT CORE + tag Blockscout" : "basis label AQUANT CORE", toCex, fromCex, dormant };
  }));
  return out;
}
export type TopMovement = Awaited<ReturnType<typeof topMovements>>[number];

/* ======================================================================
 * 4. VERDICT WHALE → PASAR (masuk ke AI Quant)
 * ====================================================================== */

export interface Evidence {
  id: string;
  label: string;
  value: string;
  dir: number; // -1..+1
  strength: number; // 0..1
  source: string;
  certainty: "terverifikasi" | "inferensi";
}
export interface MarketCtx { chg: number; oiChg: number | null; cvd: number | null; funding: number; fundingApr: number }

const usdFmt = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n) >= 1e9 ? (Math.abs(n) / 1e9).toFixed(2) + "B" : Math.abs(n) >= 1e6 ? (Math.abs(n) / 1e6).toFixed(1) + "M" : (Math.abs(n) / 1e3).toFixed(0) + "K"}`;
const clamp = (x: number, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, x));

export async function whaleVerdict(coinIn: string, mkt: MarketCtx | null) {
  const coin = coinIn.toUpperCase();
  await ensureWhaleWatcher(8000).catch(() => {});
  const snap = whaleSnapshot();
  const flows = coinFlows(24).find((x) => x.coin === coin) ?? null;
  const ex = exchangeFlows();
  const ev: Evidence[] = [];
  const risks: string[] = [];
  const relations: string[] = [];

  // (a) posisi whale perp Hyperliquid saat ini
  if (flows && flows.longUsd + flows.shortUsd > 0) {
    const tot = flows.longUsd + flows.shortUsd, skew = (flows.longUsd - flows.shortUsd) / tot;
    if (tot >= 5e6 && flows.nLong + flows.nShort >= 3)
      ev.push({ id: "pos", label: "Posisi whale perp (Hyperliquid)", value: `Long ${usdFmt(flows.longUsd)} (${flows.nLong} akun) vs Short ${usdFmt(flows.shortUsd)} (${flows.nShort} akun)`, dir: clamp(skew * 1.2), strength: clamp(Math.log10(tot / 5e6 + 1) / 1.2, 0.15, 1), source: "Hyperliquid clearinghouse (posisi aktual akun besar)", certainty: "terverifikasi" });
    else risks.push(`Posisi whale ${coin} di Hyperliquid kecil/sedikit akun (${usdFmt(tot)}, ${flows.nLong + flows.nShort} akun): bukti lemah.`);
  } else risks.push(`Tidak ada posisi whale ${coin} yang terlacak di Hyperliquid (koin mungkin tidak ada di venue itu atau di luar 80 akun terbesar).`);

  // (b) akumulasi / distribusi 24 jam dari perubahan posisi
  if (flows && (flows.accWallets || flows.distWallets)) {
    const net = flows.posNet;
    ev.push({ id: "acc", label: "Akumulasi vs distribusi (24 jam)", value: `Net ${usdFmt(net)} · ${flows.accWallets} akun mengakumulasi / ${flows.distWallets} mendistribusi`, dir: clamp(net / 15e6), strength: clamp(Math.log10(Math.abs(net) / 1e6 + 1) / 1.5, 0.1, 1), source: "Selisih posisi antar-polling Hyperliquid (open/tambah/kurangi/tutup/balik)", certainty: "terverifikasi" });
  }

  // (c) trade market besar (taker)
  if (flows && flows.buyUsd + flows.sellUsd > 0) {
    const net = flows.buyUsd - flows.sellUsd, tot = flows.buyUsd + flows.sellUsd;
    ev.push({ id: "trade", label: "Market order besar (OKX perp + Coinbase spot)", value: `Beli ${usdFmt(flows.buyUsd)} vs jual ${usdFmt(flows.sellUsd)}`, dir: clamp(net / tot), strength: clamp(Math.log10(tot / 1e6 + 1) / 1.5, 0.1, 0.8), source: "Eksekusi taker publik; sisi agresor terverifikasi, identitas pelaku tidak diketahui", certainty: "terverifikasi" });
  }

  // (d) arus exchange on-chain
  const stableIn = ex.assets.filter((a) => a.asset === "USDT" || a.asset === "USDC").reduce((s, a) => s + a.w[24].inUsd - a.w[24].outUsd, 0);
  const own = ex.assets.find((a) => a.asset === coin);
  if (own) {
    const net = own.w[24].inUsd - own.w[24].outUsd;
    ev.push({ id: "cex-own", label: `Arus ${coin} ke/dari bursa (24 jam)`, value: `Masuk ${usdFmt(own.w[24].inUsd)} · keluar ${usdFmt(own.w[24].outUsd)} · net ${usdFmt(net)}`, dir: clamp(-net / 30e6), strength: clamp(Math.log10(Math.abs(net) / 1e6 + 1) / 1.5, 0.1, 0.9), source: "On-chain publik, hanya alamat bursa berlabel; net masuk bursa = tekanan jual potensial", certainty: "terverifikasi" });
  }
  if (Math.abs(stableIn) > 1e6)
    ev.push({ id: "cex-stable", label: "Arus stablecoin ke bursa (pasar luas)", value: `Net ${usdFmt(stableIn)} USDT+USDC ke bursa (24 jam)`, dir: clamp(stableIn / 200e6) * 0.6, strength: 0.3, source: "On-chain publik (alamat bursa berlabel). Daya beli masuk, tidak spesifik untuk satu koin", certainty: "inferensi" });
  if (!own && !["BTC"].includes(coin)) risks.push(`Arus on-chain ${coin} ke bursa tidak tercakup (watcher hanya memantau ETH, USDT, USDC).`);
  if (coin === "BTC") risks.push("Arus BTC ke/dari bursa tidak tercakup: hanya transaksi mempool besar yang dipantau, tanpa label bursa.");

  // skor
  const W: Record<string, number> = { pos: 0.3, acc: 0.3, trade: 0.2, "cex-own": 0.2, "cex-stable": 0.1 };
  const used = ev.filter((e) => W[e.id]);
  const wsum = used.reduce((s, e) => s + W[e.id] * e.strength, 0);
  const score = wsum > 0 ? used.reduce((s, e) => s + W[e.id] * e.strength * e.dir, 0) / wsum : 0;
  const lean: "LONG" | "SHORT" | "WAIT" = used.length >= 2 && score >= 0.25 ? "LONG" : used.length >= 2 && score <= -0.25 ? "SHORT" : "WAIT";

  // hubungan whale ↔ struktur pasar
  if (mkt && used.length) {
    const wd = Math.sign(score) * (Math.abs(score) >= 0.2 ? 1 : 0);
    if (wd !== 0) {
      if (wd > 0 && mkt.chg < -0.02) relations.push(`Whale condong LONG saat harga turun ${(mkt.chg * 100).toFixed(1)}% (7 hari): pola serapan/dip-buy; risiko: menahan pisau jatuh bila tren belum berbalik.`);
      if (wd > 0 && mkt.chg > 0.02) relations.push(`Whale condong LONG searah kenaikan ${(mkt.chg * 100).toFixed(1)}%: mengikuti tren, bukan antisipasi.`);
      if (wd < 0 && mkt.chg > 0.02) relations.push(`Whale condong SHORT/distribusi saat harga naik ${(mkt.chg * 100).toFixed(1)}%: indikasi distribusi ke ritel; konfirmasi dengan CVD.`);
      if (wd < 0 && mkt.chg < -0.02) relations.push(`Whale condong SHORT searah penurunan ${(mkt.chg * 100).toFixed(1)}%: tekanan jual berlanjut.`);
      if (mkt.cvd != null) relations.push(Math.sign(mkt.cvd) === wd ? "CVD taker searah dengan kondisi whale: konfirmasi aliran order." : "CVD taker berlawanan dengan arah whale: sinyal campuran.");
      if (mkt.oiChg != null && Math.abs(mkt.oiChg) > 0.02) relations.push(`OI ${mkt.oiChg > 0 ? "naik" : "turun"} ${(mkt.oiChg * 100).toFixed(1)}%: ${mkt.oiChg > 0 ? "posisi baru masuk; leverage menumpuk." : "posisi ditutup; deleveraging."}`);
      if ((wd > 0 && mkt.fundingApr > 0.3) || (wd < 0 && mkt.fundingApr < -0.3)) risks.push(`Funding ${(mkt.fundingApr * 100).toFixed(0)}%/tahun searah dengan whale: posisi ramai (crowded), rawan squeeze berlawanan.`);
    }
  } else if (!mkt) risks.push("Konteks pasar (harga, OI, CVD, funding) tidak tersedia: hubungan whale ↔ pasar tidak dinilai.");

  const dirs = used.map((e) => Math.sign(e.dir)).filter(Boolean);
  if (dirs.length >= 2 && new Set(dirs).size > 1) risks.push("Bukti whale saling bertentangan: kesimpulan lemah.");
  const since = snap.startedAt ? Date.now() - snap.startedAt : 0;
  if (snap.warming || since < 15 * 60_000) risks.push("Watcher whale baru berjalan: data akumulasi/arus baru mencakup beberapa menit terakhir (di Vercel watcher dipanaskan per permintaan).");
  risks.push("Lapisan whale tidak punya riwayat dalam untuk validasi walk-forward: bobotnya heuristik dan TIDAK mengubah skor kuantitatif tervalidasi.");

  // Dibatasi maksimal "sedang": lapisan ini tidak tervalidasi walk-forward.
  const confidence: "sedang" | "rendah" = used.length >= 3 && !snap.warming && since >= 30 * 60_000 ? "sedang" : "rendah";
  return {
    coin, lean, score, confidence, evidence: ev, relations, risks,
    coverage: { sinceMs: since, ticks: snap.ticks, warming: snap.warming, trackedAccounts: snap.whales, errors: snap.errors },
    realtime: "near-real-time: polling 15 dtk (trade) dan ±60 dtk (posisi, on-chain); di Vercel diperbarui saat ada yang membuka",
    at: Date.now(),
  };
}
export type WhaleVerdict = Awaited<ReturnType<typeof whaleVerdict>>;

/** Gabungkan keputusan kuantitatif tervalidasi dengan kondisi whale. Tidak mengubah skor tervalidasi. */
export function confluence(quantIn: string, w: WhaleVerdict) {
  const quant: "LONG" | "SHORT" | "WAIT" = quantIn === "LONG" || quantIn === "SHORT" ? quantIn : "WAIT";
  if (quant === "WAIT" && w.lean === "WAIT") return { status: "netral", text: "Quant WAIT dan whale tanpa arah jelas: tidak ada keunggulan." };
  if (quant === "WAIT") return { status: "bukti-awal", text: `Quant WAIT (belum terbukti). Whale condong ${w.lean} (skor ${w.score.toFixed(2)}, keyakinan ${w.confidence}) tetapi belum tervalidasi: pantau, jangan entri hanya karena whale.` };
  if (w.lean === "WAIT") return { status: "tanpa-konfirmasi", text: `Quant ${quant} tanpa konfirmasi whale: jalankan sesuai aturan quant, ukuran normal.` };
  if (w.lean === quant) return { status: "selaras", text: `Quant ${quant} didukung aktivitas whale (skor ${w.score.toFixed(2)}): konfluensi positif; ukuran posisi tetap mengikuti aturan risiko.` };
  return { status: "bertentangan", text: `Quant ${quant} BERTENTANGAN dengan whale (${w.lean}, skor ${w.score.toFixed(2)}): kurangi ukuran atau tunggu konfirmasi.` };
}
