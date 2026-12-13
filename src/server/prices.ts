import { parseKey } from "@/lib/priceKey";
import { cached, getJson } from "./cache";
import { binanceAll, bybitAll, hyperliquidAll, okxAll } from "./derivs";
import { GECKO, geckoHeaders } from "./sources";

/**
 * Resolver harga universal. Urutan (berhenti di yang pertama menemukan):
 *  1. Bursa terpusat: Binance spot, lalu perpetual OKX, Binance, Bybit, Hyperliquid (bulk, cache 4 dtk)
 *  2. CoinGecko (koin berperingkat, sekitar 17 ribu aset; tertunda beberapa menit)
 *  3. DexScreener (token DEX di semua chain; pool dengan likuiditas terbesar)
 * Kontrak token (alamat) langsung ke DexScreener. Awalan 1000/k dinormalkan ke harga per 1 token.
 */
export interface Quote {
  key: string;
  symbol: string;
  name: string | null;
  price: number;
  source: string;
  sources: string[];
  venue: "cex-spot" | "cex-perp" | "dex" | "aggregator";
  perp: boolean;
  liquidityUsd: number | null;
  volumeUsd: number | null;
  detail: string | null;
  address: string | null;
  freshness: "realtime" | "delayed";
  /** harga per 1 token (sudah dibagi 1000/10000/1000000 bila kontrak dikutip per lot) */
  lot: number;
  at: number;
}

const SCALE = /^(1000000|10000|1000)([A-Z0-9]+)$/;
const ok = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && x > 0;
const num = (x: unknown) => { const v = typeof x === "number" ? x : Number(x); return Number.isFinite(v) ? v : null; };

async function binanceSpot() {
  const rows = await getJson<{ symbol: string; lastPrice: string; quoteVolume: string }[]>("https://data-api.binance.vision/api/v3/ticker/24hr?type=MINI");
  return rows.filter((r) => r.symbol.endsWith("USDT")).map((r) => ({ coin: r.symbol.slice(0, -4), price: num(r.lastPrice), vol: num(r.quoteVolume) }));
}

async function loadBulk(): Promise<Map<string, Quote>> {
  const [spot, okx, bin, byb, hl] = await Promise.allSettled([binanceSpot(), okxAll(), binanceAll(), bybitAll(), hyperliquidAll()]);
  const map = new Map<string, Quote>();
  const at = Date.now();
  const add = (coin: string, price: number | null, vol: number | null, label: string, perp: boolean) => {
    if (!ok(price)) return;
    const m = SCALE.exec(coin);
    // Kontrak "1000PEPE" dikutip per 1000 token: simpan harga per token di kunci dasar, dan harga per lot di kunci aslinya.
    const entries: [string, number, number][] = m ? [[m[2], price / Number(m[1]), Number(m[1])], [coin, price, 1]] : [[coin, price, 1]];
    for (const [key, p, lot] of entries) {
      const cur = map.get(key);
      if (cur) {
        if (!cur.sources.includes(label)) cur.sources.push(label);
        if (perp) cur.perp = true;
        if (cur.volumeUsd == null && vol != null) cur.volumeUsd = vol;
        continue;
      }
      map.set(key, { key, symbol: key, name: null, price: p, source: label, sources: [label], venue: perp ? "cex-perp" : "cex-spot", perp, liquidityUsd: null, volumeUsd: vol, detail: null, address: null, freshness: "realtime", lot, at });
    }
  };
  if (spot.status === "fulfilled") for (const r of spot.value) add(r.coin, r.price, r.vol, "Binance spot", false);
  const perps: [PromiseSettledResult<{ coin: string; price: number | null; volumeUsd: number | null }[]>, string][] = [[okx, "OKX perp"], [bin, "Binance perp"], [byb, "Bybit perp"], [hl, "Hyperliquid perp"]];
  for (const [res, label] of perps) if (res.status === "fulfilled") for (const r of res.value) add(r.coin, r.price, r.volumeUsd, label, true);
  if (!map.size) throw new Error("Semua sumber harga bursa gagal dihubungi");
  return map;
}

/* ---------------- CoinGecko ---------------- */
async function cgPrice(id: string, symbol: string | null, name: string | null): Promise<Quote | null> {
  const d = await getJson<Record<string, { usd?: number; usd_24h_vol?: number; last_updated_at?: number }>>(`${GECKO}/simple/price?ids=${encodeURIComponent(id)}&vs_currencies=usd&include_24hr_vol=true&include_last_updated_at=true`, { headers: geckoHeaders() });
  const x = d[id];
  if (!x || !ok(x.usd)) return null;
  const ageMin = x.last_updated_at ? (Date.now() / 1000 - x.last_updated_at) / 60 : null;
  return { key: `cg:${id}`, symbol: (symbol ?? id).toUpperCase(), name, price: x.usd, source: "CoinGecko", sources: ["CoinGecko"], venue: "aggregator", perp: false, liquidityUsd: null, volumeUsd: x.usd_24h_vol ?? null, detail: ageMin != null ? `agregat, diperbarui ${Math.round(ageMin)} menit lalu` : "agregat harga lintas bursa", address: null, freshness: "delayed", lot: 1, at: Date.now() };
}
async function cgBySymbol(sym: string): Promise<Quote | null> {
  const id = await cached(`px:cgs:${sym}`, 600_000, async () => {
    const s = await getJson<{ coins: { id: string; symbol: string; name: string; market_cap_rank: number | null }[] }>(`${GECKO}/search?query=${encodeURIComponent(sym)}`, { headers: geckoHeaders() });
    const m = s.coins.filter((c) => c.symbol.toUpperCase() === sym && c.market_cap_rank != null).sort((a, b) => (a.market_cap_rank as number) - (b.market_cap_rank as number))[0];
    return m ? { id: m.id, name: m.name } : null;
  }).then((r) => r.value).catch(() => null);
  return id ? cgPrice(id.id, sym, id.name) : null;
}

/* ---------------- DexScreener ---------------- */
interface DsPair { chainId: string; dexId: string; url: string; baseToken: { address: string; symbol: string; name: string }; quoteToken: { symbol: string }; priceUsd?: string; liquidity?: { usd?: number }; volume?: { h24?: number } }
function bestPair(pairs: DsPair[] | null | undefined, match: (p: DsPair) => boolean): DsPair | null {
  return (pairs ?? []).filter((p) => match(p) && ok(Number(p.priceUsd))).sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0))[0] ?? null;
}
function dexQuote(key: string, p: DsPair): Quote {
  return { key, symbol: p.baseToken.symbol.toUpperCase(), name: p.baseToken.name, price: Number(p.priceUsd), source: "DexScreener", sources: ["DexScreener"], venue: "dex", perp: false, liquidityUsd: p.liquidity?.usd ?? null, volumeUsd: p.volume?.h24 ?? null, detail: `${p.chainId} · ${p.dexId} · pasangan ${p.quoteToken.symbol}`, address: p.baseToken.address, freshness: "realtime", lot: 1, at: Date.now() };
}
async function dexBySymbol(sym: string): Promise<Quote | null> {
  const d = await getJson<{ pairs: DsPair[] | null }>(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(sym)}`);
  const p = bestPair(d.pairs, (x) => x.baseToken.symbol.toUpperCase() === sym);
  return p ? dexQuote(sym, p) : null;
}
async function dexByAddress(addr: string): Promise<Quote | null> {
  const d = await getJson<{ pairs: DsPair[] | null }>(`https://api.dexscreener.com/latest/dex/tokens/${addr}`);
  const p = bestPair(d.pairs, (x) => x.baseToken.address.toLowerCase() === addr.toLowerCase());
  return p ? dexQuote(addr, p) : null;
}

async function resolveOne(key: string, kind: "symbol" | "address" | "cg"): Promise<Quote | null> {
  try {
    if (kind === "address") return await dexByAddress(key);
    if (kind === "cg") return await cgPrice(key.slice(3), null, null);
    return (await cgBySymbol(key)) ?? (await dexBySymbol(key));
  } catch { return null; }
}

/** Harga banyak kunci sekaligus. Kunci yang tidak ditemukan di sumber mana pun bernilai null (tidak pernah dikarang). */
export async function quotesFor(rawKeys: string[]) {
  const parsed = [...new Map(rawKeys.map(parseKey).filter((x): x is NonNullable<typeof x> => !!x).map((x) => [x.key, x])).values()].slice(0, 50);
  const bulkRes = await cached("px:bulk", 4_000, loadBulk).catch(() => null);
  const out: Record<string, Quote | null> = {};
  await Promise.all(parsed.map(async ({ key, kind }) => {
    const hit = kind === "symbol" ? bulkRes?.value.get(key) : undefined;
    if (hit) { out[key] = hit; return; }
    out[key] = await cached(`px:one:${key}`, 8_000, () => resolveOne(key, kind)).then((r) => r.value).catch(() => null);
  }));
  return { quotes: out, at: bulkRes?.at ?? Date.now(), stale: bulkRes?.stale ?? false };
}
