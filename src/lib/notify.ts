/** Notifikasi browser yang andal: lewat service worker (wajib di Android), cadangan Notification biasa. */
export type NotifyState = "unsupported" | "denied" | "default" | "granted";

export function notifyState(): NotifyState {
  if (typeof Notification === "undefined") return "unsupported";
  return Notification.permission as NotifyState;
}

export async function askPermission(): Promise<NotifyState> {
  if (typeof Notification === "undefined") return "unsupported";
  if (Notification.permission === "granted") return "granted";
  try { return (await Notification.requestPermission()) as NotifyState; } catch { return "denied"; }
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  try { return (await navigator.serviceWorker.getRegistration("/")) ?? (await navigator.serviceWorker.register("/sw.js")); } catch { return null; }
}

export async function showNote(title: string, body: string, tag: string, url = "/"): Promise<boolean> {
  if (notifyState() !== "granted") return false;
  const opts: NotificationOptions = { body, tag, silent: true, icon: "/notif-icon.png", badge: "/notif-badge.png", data: { url } };
  try {
    const reg = await registration();
    if (reg) { await navigator.serviceWorker.ready; await reg.showNotification(title, opts); return true; }
  } catch { /* coba cara biasa */ }
  try { new Notification(title, opts); return true; } catch { return false; }
}
