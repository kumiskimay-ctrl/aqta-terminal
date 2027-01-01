// Pengirim Telegram. Token hanya dibaca dari environment dan tidak pernah ditulis ke log.
export const telegramOn = () => !!(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);

/** pesan yang belum sampai (koneksi putus) disimpan dan dikirim ulang; paling banyak 20 */
const queue = [];

async function post(text) {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat } = process.env;
  for (let i = 0; i < 2; i++) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ chat_id: chat, text }), signal: AbortSignal.timeout(8000),
      });
      if (res.ok) return "sent";
      if (res.status < 500 && res.status !== 429) { console.log(`Telegram menolak (HTTP ${res.status}): periksa token dan chat id`); return "rejected"; }
    } catch { /* coba lagi */ }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return "retry";
}

/** Kirim antrean secara berurutan. true bila semuanya terkirim. */
export async function flush() {
  let ok = true;
  while (queue.length) {
    const { text, at } = queue[0];
    const late = Date.now() - at > 2 * 60_000 ? ` (tertunda ${Math.round((Date.now() - at) / 60_000)} menit)` : "";
    const result = await post(text + late);
    if (result === "retry") { console.log("Telegram belum terkirim, akan dicoba lagi"); return false; }
    queue.shift();
    if (result === "rejected") ok = false;
  }
  return ok;
}

export async function send(text) {
  console.log(text);
  if (!telegramOn()) return false;
  queue.push({ text, at: Date.now() });
  if (queue.length > 20) queue.shift();
  return flush();
}

/** Daftar chat yang pernah mengirim pesan ke bot, untuk mengisi TELEGRAM_CHAT_ID. */
export async function chats() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN belum diisi");
  let body;
  try { body = await (await fetch(`https://api.telegram.org/bot${token}/getUpdates`, { signal: AbortSignal.timeout(8000) })).json(); }
  catch { throw new Error("Telegram tidak bisa dihubungi"); }
  if (!body.ok) throw new Error("Token ditolak Telegram");
  return [...new Map(body.result.map((u) => u.message?.chat).filter(Boolean).map((c) => [c.id, c.first_name ?? c.title ?? ""]))];
}
