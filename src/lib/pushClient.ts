/** Langganan Web Push di perangkat ini: notifikasi tetap datang walau terminal ditutup. */
export const PUSH_PREFS_KEY = "aqta:push:prefs:v1";
export const PUSH_ON_KEY = "aqta:push:on:v1";
export const PUSH_OPTOUT_KEY = "aqta:push:optout:v1";
export const PUSH_DISMISS_KEY = "aqta:push:dismiss:v1";
export interface PushPrefsUi {
  whale: { on: boolean; minUsd: number };
  positions: { on: boolean; minUsd: number };
  buzz: { on: boolean };
}
export const DEFAULT_PUSH: PushPrefsUi = { whale: { on: true, minUsd: 5_000_000 }, positions: { on: true, minUsd: 5_000_000 }, buzz: { on: true } };

export function pushSupported(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}
export const pushIsOn = () => { try { return localStorage.getItem(PUSH_ON_KEY) === "1"; } catch { return false; } };

const b64 = (s: string) => {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};
async function reg() {
  return (await navigator.serviceWorker.getRegistration("/")) ?? (await navigator.serviceWorker.register("/sw.js"));
}
function activeAlerts() {
  try { return JSON.parse(localStorage.getItem("aqta:price-alerts:v1") ?? "[]"); } catch { return []; }
}

/** Aktifkan atau perbarui. Mengembalikan pesan galat bila gagal. */
export async function pushEnable(prefs: PushPrefsUi): Promise<string | null> {
  if (!pushSupported()) return "Browser ini belum mendukung notifikasi latar belakang. Di iPhone, tambahkan terminal ke Layar Utama dulu.";
  if (Notification.permission === "default") await Notification.requestPermission();
  if (Notification.permission !== "granted") return "Izin notifikasi ditolak. Aktifkan lewat pengaturan situs di browser.";
  try {
    const r = await reg();
    await navigator.serviceWorker.ready;
    let sub = await r.pushManager.getSubscription();
    if (!sub) {
      const k = await fetch("/api/push/key");
      if (!k.ok) return "Server belum siap untuk notifikasi latar belakang.";
      const { key } = (await k.json()) as { key: string };
      sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
    }
    const res = await fetch("/api/push/sync", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ subscription: sub.toJSON(), prefs, alerts: activeAlerts() }) });
    if (!res.ok) return "Gagal menyimpan langganan. Coba lagi.";
    localStorage.setItem(PUSH_ON_KEY, "1");
    localStorage.removeItem(PUSH_OPTOUT_KEY);
    localStorage.setItem(PUSH_PREFS_KEY, JSON.stringify(prefs));
    return null;
  } catch { return "Gagal mengaktifkan notifikasi latar belakang."; }
}
export async function pushDisable(): Promise<void> {
  try {
    const r = await navigator.serviceWorker.getRegistration("/");
    const sub = await r?.pushManager.getSubscription();
    if (sub) { await fetch("/api/push/sync", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }); await sub.unsubscribe(); }
  } catch { /* abaikan */ }
  try { localStorage.removeItem(PUSH_ON_KEY); localStorage.setItem(PUSH_OPTOUT_KEY, "1"); } catch { /* abaikan */ }
}
/** Dipanggil saat alert harga berubah supaya server ikut memantau. */
export async function pushSyncAlerts(): Promise<void> {
  if (!pushSupported() || !pushIsOn()) return;
  let prefs = DEFAULT_PUSH;
  try { prefs = { ...DEFAULT_PUSH, ...JSON.parse(localStorage.getItem(PUSH_PREFS_KEY) ?? "{}") }; } catch { /* default */ }
  await pushEnable(prefs);
}

async function endpointNow(): Promise<string | null> {
  try { const r = await navigator.serviceWorker.getRegistration("/"); return (await r?.pushManager.getSubscription())?.endpoint ?? null; } catch { return null; }
}
/** Minta server mengecek dan mengirim notifikasi untuk perangkat ini sekarang (tanpa menunggu penjadwal). */
export async function pushTick(): Promise<void> {
  if (!pushSupported() || !pushIsOn() || Notification.permission !== "granted") return;
  const endpoint = await endpointNow(); if (!endpoint) return;
  try { await fetch("/api/push/tick", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint }) }); } catch { /* coba lagi nanti */ }
}
/** Kirim notifikasi uji ke perangkat ini. Mengembalikan pesan hasil. */
export async function pushTest(): Promise<{ ok: boolean; msg: string }> {
  if (!pushSupported()) return { ok: false, msg: "Browser ini belum mendukung notifikasi latar belakang." };
  if (Notification.permission !== "granted") return { ok: false, msg: "Izin notifikasi belum diberikan. Klik ikon gembok di sebelah alamat situs, ubah Notifikasi menjadi Izinkan, lalu muat ulang." };
  const endpoint = await endpointNow();
  if (!endpoint) return { ok: false, msg: "Perangkat ini belum berlangganan. Matikan lalu aktifkan lagi." };
  try {
    const r = await fetch("/api/push/test", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint }) });
    const j = (await r.json()) as { ok?: boolean; error?: string };
    return j.ok ? { ok: true, msg: "Layanan push browser MENERIMA notifikasi uji. Bila belum tampil dalam 10 detik, penyebabnya di perangkat: Windows Pengaturan > Sistem > Notifikasi (aktifkan browser Anda dan matikan Focus Assist), lalu cek chrome://settings/content/notifications." } : { ok: false, msg: j.error ?? "Gagal mengirim notifikasi uji." };
  } catch { return { ok: false, msg: "Tidak bisa menghubungi server." }; }
}

/**
 * Pelanggan tidak perlu mengatur apa pun: bila izin sudah diberikan (dan pengguna tidak pernah mematikan),
 * langganan dibuat atau dipulihkan otomatis tiap terminal dibuka (mis. langganan kedaluwarsa, ganti browser, data dibersihkan).
 */
export async function pushAutoHeal(): Promise<void> {
  if (!pushSupported() || Notification.permission !== "granted") return;
  try {
    if (localStorage.getItem(PUSH_OPTOUT_KEY) === "1") return;
    const r = await navigator.serviceWorker.getRegistration("/");
    const sub = r ? await r.pushManager.getSubscription() : null;
    if (pushIsOn() && sub) return;
    let prefs = DEFAULT_PUSH;
    try { prefs = { ...DEFAULT_PUSH, ...JSON.parse(localStorage.getItem(PUSH_PREFS_KEY) ?? "{}") }; } catch { /* default */ }
    await pushEnable(prefs);
  } catch { /* coba lagi pada kunjungan berikutnya */ }
}
