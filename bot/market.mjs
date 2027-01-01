// Data pasar publik (tanpa kunci).
import { pool } from "@/server/quant/data";
import { getJson } from "@/server/cache";

const BASE = "https://data-api.binance.vision/api/v3";
const DAY = 86_400_000;
const NOT_CRYPTO = new Set(["USDC", "FDUSD", "TUSD", "USDP", "DAI", "BUSD", "USD1", "USDE", "USDS", "XUSD", "RLUSD", "EUR", "EURI", "TRY", "BRL", "GBP", "AUD", "PAXG", "XAUT", "WBTC", "WBETH", "BNSOL"]);

export async function topCoins(n) {
  const rows = await getJson(`${BASE}/ticker/24hr?type=MINI`);
  return rows
    .filter((r) => r.symbol.endsWith("USDT"))
    .map((r) => ({ coin: r.symbol.slice(0, -4), v: Number(r.quoteVolume) }))
    .filter((r) => /^[A-Z0-9]+$/.test(r.coin) && !NOT_CRYPTO.has(r.coin))
    .sort((a, b) => b.v - a.v)
    .slice(0, n)
    .map((r) => r.coin);
}

const toBars = (rows) => rows.filter((r) => Number(r[0]) + DAY <= Date.now())
  .map((r) => ({ t: Number(r[0]), o: Number(r[1]), h: Number(r[2]), l: Number(r[3]), c: Number(r[4]), v: Number(r[7]), tb: Number(r[10]) }));

/** Bar harian tertutup. `full` = seluruh riwayat (untuk uji data lama). */
export async function fetchBars(coins, full = false) {
  const res = await pool(coins, 4, async (coin) => {
    if (!full) return toBars(await getJson(`${BASE}/klines?symbol=${coin}USDT&interval=1d&limit=600`));
    const all = [];
    for (let start = 0, page = 0; page < 10; page++) {
      const rows = await getJson(`${BASE}/klines?symbol=${coin}USDT&interval=1d&startTime=${start}&limit=1000`);
      all.push(...rows);
      if (rows.length < 1000) break;
      start = Number(rows.at(-1)[0]) + DAY;
    }
    return toBars(all);
  });
  return Object.fromEntries(coins.flatMap((k, i) => (res[i].status === "fulfilled" && res[i].value.length ? [[k, res[i].value]] : [])));
}

export async function fetchPrices(coins) {
  const out = {};
  const res = await pool(coins, 5, (coin) => getJson(`${BASE}/ticker/price?symbol=${coin}USDT`));
  res.forEach((r, i) => { if (r.status === "fulfilled" && Number(r.value.price) > 0) out[coins[i]] = Number(r.value.price); });
  if (coins.length && !Object.keys(out).length) throw new Error("tidak ada harga");
  return out;
}
