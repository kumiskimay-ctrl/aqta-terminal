// Data seluruh pasar USDT-M Perpetual (publik, tanpa kunci, tidak bisa mengirim order).
const REST = "https://fapi.binance.com";
const WS = "wss://fstream.binance.com/market/ws/!markPrice@arr@1s";
const NOT_CRYPTO = new Set(["USDC", "FDUSD", "TUSD", "USDP", "DAI", "BUSD", "USD1", "USDE", "USDS", "XUSD", "RLUSD", "PAXG", "XAUT"]);
const IV = { "5m": 3e5, "15m": 9e5, "1h": 36e5, "4h": 144e5, "1d": 864e5 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// batas bursa 2400 bobot per menit; dipakai separuhnya saja
let minute = 0, used = 0, blockedUntil = 0;
export async function get(path, weight = 1, urgent = false) {
  if (Date.now() < blockedUntil) throw new Error("dibatasi bursa, menunggu");
  for (;;) {
    const now = Math.floor(Date.now() / 60_000);
    if (now !== minute) { minute = now; used = 0; }
    if (urgent || used + weight <= 1200) break; // harga untuk menjaga posisi tidak boleh antre di belakang pemindaian
    await sleep(60_000 - (Date.now() % 60_000) + 200);
  }
  used += weight;
  const res = await fetch(`${REST}${path}`, { signal: AbortSignal.timeout(10_000) });
  if (res.status === 429 || res.status === 418) {
    blockedUntil = Date.now() + (Number(res.headers.get("retry-after")) || 120) * 1000;
    throw new Error(`dibatasi bursa (HTTP ${res.status})`);
  }
  if (!res.ok) throw new Error(`data futures HTTP ${res.status}`);
  return res.json();
}

/** SEMUA kontrak perpetual bermargin USDT. Yang tidak boleh ditradingkan tetap dicatat beserta alasannya. */
export async function contracts() {
  const info = await get("/fapi/v1/exchangeInfo");
  const out = {};
  for (const s of info.symbols) {
    if (s.quoteAsset !== "USDT" || !String(s.contractType).includes("PERPETUAL")) continue;
    const f = (name) => s.filters.find((x) => x.filterType === name) ?? {};
    const lot = f("MARKET_LOT_SIZE").stepSize ? f("MARKET_LOT_SIZE") : f("LOT_SIZE");
    const excluded = s.status !== "TRADING" ? `kontrak tidak aktif (${s.status})`
      : s.contractType !== "PERPETUAL" || (s.underlyingType && s.underlyingType !== "COIN") ? "bukan aset kripto"
      : NOT_CRYPTO.has(s.baseAsset) ? "stablecoin atau aset patokan"
      : !/^[A-Z0-9]+$/.test(s.baseAsset) ? "nama simbol tidak didukung" : "";
    out[s.baseAsset] = { symbol: s.symbol, status: s.status, excluded, stepSize: Number(lot.stepSize ?? 0), minQty: Number(lot.minQty ?? 0), maxQty: Number(lot.maxQty ?? 0), tickSize: Number(f("PRICE_FILTER").tickSize ?? 0), minNotional: Number(f("MIN_NOTIONAL").notional ?? 0) };
  }
  if (!Object.keys(out).length) throw new Error("daftar kontrak kosong");
  return out;
}
export const tickers = async () => Object.fromEntries((await get("/fapi/v1/ticker/24hr", 40)).map((t) => [t.symbol, Number(t.quoteVolume)]));

export async function klines(symbol, tf, limit = 250) {
  const rows = await get(`/fapi/v1/klines?symbol=${symbol}&interval=${tf}&limit=${limit}`, 2);
  return rows.filter((r) => Number(r[0]) + IV[tf] <= Date.now()).map((r) => ({ t: Number(r[0]), o: Number(r[1]), h: Number(r[2]), l: Number(r[3]), c: Number(r[4]), v: Number(r[7]), tb: Number(r[10]) }));
}
/** perubahan minat terbuka 6 jam terakhir */
export async function oiChange(symbol) {
  const rows = await get(`/futures/data/openInterestHist?symbol=${symbol}&period=1h&limit=7`);
  const a = Number(rows[0]?.sumOpenInterest), b = Number(rows.at(-1)?.sumOpenInterest);
  return a > 0 && b > 0 ? b / a - 1 : undefined;
}
/** ketimpangan buku order (-1..1) dan selisih jual-beli */
export async function book(symbol) {
  const d = await get(`/fapi/v1/depth?symbol=${symbol}&limit=50`, 2);
  const sum = (side) => side.reduce((a, [p, q]) => a + Number(p) * Number(q), 0);
  const bid = sum(d.bids), ask = sum(d.asks), b = Number(d.bids[0]?.[0]), a = Number(d.asks[0]?.[0]);
  return { bookImbalance: bid + ask > 0 ? (bid - ask) / (bid + ask) : undefined, spread: a > 0 && b > 0 ? (a - b) / ((a + b) / 2) : undefined };
}

/** Harga mark dan funding semua kontrak: WebSocket, dengan REST sebagai cadangan. */
export function markFeed(WebSocketImpl = globalThis.WebSocket) {
  const marks = new Map(); // symbol -> { price, funding, at }
  let socket = null, last = 0, retry = 1000, closed = false, source = "belum ada";
  const put = (symbol, price, funding) => { if (price > 0) marks.set(symbol, { price, funding: Number.isFinite(funding) ? funding : 0, at: Date.now() }); };
  const connect = () => {
    if (closed || !WebSocketImpl) return;
    try {
      socket = new WebSocketImpl(WS);
      socket.onmessage = (e) => {
        try { for (const m of JSON.parse(e.data)) put(m.s, Number(m.p), Number(m.r)); last = Date.now(); retry = 1000; } catch { /* pesan rusak diabaikan */ }
      };
      socket.onerror = () => {};
      socket.onclose = () => { socket = null; if (!closed) setTimeout(connect, (retry = Math.min(retry * 2, 60_000))).unref?.(); };
    } catch { setTimeout(connect, (retry = Math.min(retry * 2, 60_000))).unref?.(); }
  };
  connect();
  return {
    /** harga yang masih segar (umur <= 30 detik) */
    async read() {
      if (Date.now() - last > 15_000) {
        if (socket && last && Date.now() - last > 60_000) socket.close(); // sambungan diam: buat ulang
        for (const m of await get("/fapi/v1/premiumIndex", 10, true)) put(m.symbol, Number(m.markPrice), Number(m.lastFundingRate));
        source = "REST";
      } else source = "WebSocket";
      const out = {};
      for (const [symbol, m] of marks) if (Date.now() - m.at <= 30_000) out[symbol] = m;
      return out;
    },
    source: () => source,
    close() { closed = true; socket?.close(); },
  };
}
