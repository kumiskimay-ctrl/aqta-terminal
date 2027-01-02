// Data pasar publik (tanpa kunci).
import { pool } from "@/server/quant/data";
import { getJson } from "@/server/cache";
import { TIMEFRAMES } from "@/server/bot/config";

const BASE = "https://data-api.binance.vision/api/v3";
const DAY = 86_400_000;
const NOT_CRYPTO = new Set(["USDC", "FDUSD", "TUSD", "USDP", "DAI", "BUSD", "USD1", "USDE", "USDS", "XUSD", "RLUSD", "EUR", "EURI", "TRY", "BRL", "GBP", "AUD", "PAXG", "XAUT", "WBTC", "WBETH", "BNSOL"]);

export async function topCoins(n, minVolume = 0) {
  const rows = await getJson(`${BASE}/ticker/24hr?type=MINI`);
  return rows
    .filter((r) => r.symbol.endsWith("USDT"))
    .map((r) => ({ coin: r.symbol.slice(0, -4), v: Number(r.quoteVolume) }))
    .filter((r) => /^[A-Z0-9]+$/.test(r.coin) && !NOT_CRYPTO.has(r.coin) && r.v >= minVolume)
    .sort((a, b) => b.v - a.v)
    .slice(0, n)
    .map((r) => r.coin);
}

const toBars = (rows, iv) => rows.filter((r) => Number(r[0]) + iv <= Date.now())
  .map((r) => ({ t: Number(r[0]), o: Number(r[1]), h: Number(r[2]), l: Number(r[3]), c: Number(r[4]), v: Number(r[7]), tb: Number(r[10]) }));

/** Lilin yang sudah tutup. `days` diisi = riwayat panjang untuk uji data lama (0 = semua). */
export async function fetchBars(coins, tf = "1d", days) {
  const iv = TIMEFRAMES[tf].ms, url = (coin) => `${BASE}/klines?symbol=${coin}USDT&interval=${tf}`;
  const res = await pool(coins, 4, async (coin) => {
    if (days === undefined) return toBars(await getJson(`${url(coin)}&limit=600`), iv);
    const all = [];
    for (let start = days ? Date.now() - days * DAY : 0, page = 0; page < 600; page++) {
      const rows = await getJson(`${url(coin)}&startTime=${start}&limit=1000`);
      all.push(...toBars(rows, iv)); // diringkas per halaman agar hemat memori
      if (rows.length < 1000) break;
      start = Number(rows.at(-1)[0]) + iv;
    }
    return all;
  });
  return Object.fromEntries(coins.flatMap((k, i) => (res[i].status === "fulfilled" && res[i].value.length ? [[k, res[i].value]] : [])));
}

/** Semua pasangan USDT yang pernah ada di bursa, termasuk yang sudah dihapus (status BREAK). */
export async function allCoins() {
  const info = await getJson(`${BASE}/exchangeInfo`);
  return info.symbols
    .filter((s) => s.quoteAsset === "USDT")
    .map((s) => s.baseAsset)
    .filter((c) => /^[A-Z0-9]+$/.test(c) && !NOT_CRYPTO.has(c) && !/(UP|DOWN|BULL|BEAR)$/.test(c));
}

export async function fetchPrices(coins) {
  const out = {};
  const res = await pool(coins, 5, (coin) => getJson(`${BASE}/ticker/price?symbol=${coin}USDT`));
  res.forEach((r, i) => { if (r.status === "fulfilled" && Number(r.value.price) > 0) out[coins[i]] = Number(r.value.price); });
  if (coins.length && !Object.keys(out).length) throw new Error("tidak ada harga");
  return out;
}

/** Tarif funding futures terakhir (publik). Kosong bila server futures tidak bisa dijangkau. */
export async function fetchFunding(coins) {
  const out = {};
  const res = await pool(coins, 3, (coin) => getJson(`https://fapi.binance.com/fapi/v1/premiumIndex?symbol=${coin}USDT`));
  res.forEach((r, i) => { const v = Number(r.value?.lastFundingRate); if (r.status === "fulfilled" && Number.isFinite(v)) out[coins[i]] = v; });
  return out;
}
