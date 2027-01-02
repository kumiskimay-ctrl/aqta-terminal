// HANYA UNTUK UJI: harga buatan dan Telegram tiruan. Bukan data pasar, bukan bukti untung.
// /data/OFFLINE ada = koneksi internet "putus". Pesan Telegram ditulis ke /tmp/telegram.log tiap container.
import { appendFileSync, existsSync } from "node:fs";
const json = (x) => new Response(JSON.stringify(x), { headers: { "content-type": "application/json" } });
const IV = { "15m": 9e5, "1h": 36e5, "4h": 144e5, "1d": 864e5 };
globalThis.WebSocket = undefined; // tidak ada sambungan keluar saat uji
globalThis.fetch = async (url, init) => {
  const u = new URL(url), q = u.searchParams;
  if (existsSync("/data/OFFLINE")) throw new Error("koneksi terputus");
  if (u.host === "api.telegram.org") { appendFileSync("/tmp/telegram.log", JSON.parse(init.body).text.replaceAll("\n", " ") + "\n"); return json({ ok: true }); }
  if (u.pathname.endsWith("ticker/24hr") && u.host.startsWith("data-api")) return json(["BTC", "ETH", "SOL"].map((c) => ({ symbol: `${c}USDT`, quoteVolume: "50000000" })));
  if (u.pathname.endsWith("ticker/price")) return json({ price: "300" });
  if (u.pathname.endsWith("klines")) {
    const iv = IV[q.get("interval") ?? "1h"], end = Math.floor(Date.now() / iv) * iv;
    return json(Array.from({ length: 600 }, (_, i) => { const c = 300 + Math.sin(i / 7) * 3; return [end - (600 - i) * iv, c, c + 2, c - 2, c, 0, 0, 1e7, 0, 0, 5e6]; }));
  }
  return json([]);
};
