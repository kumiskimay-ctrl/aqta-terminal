/** Aturan pemberitahuan operasional. Murni (tanpa I/O) agar bisa diuji. */
import type { Config } from "./config";
import { dailyBlocked, type State } from "./portfolio";

export const OFFLINE_AFTER = 5 * 60_000;
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

export interface AlertMemory { dayKey?: string; ddKey?: string; emergency?: boolean; errors?: number; errorSent?: boolean }
export interface AlertInput { state: State | null; cfg: Config; emergency: boolean; error: string }

/** Peringatan risiko dan galat, masing-masing dikirim sekali sampai keadaannya berubah. */
export function alerts(prev: AlertMemory, i: AlertInput): { next: AlertMemory; messages: string[] } {
  const next = { ...prev }, messages: string[] = [], s = i.state;
  if (i.emergency !== !!prev.emergency) messages.push(i.emergency ? "[RISIKO] Tombol darurat dipasang: semua posisi ditutup, tidak ada posisi baru" : "[BOT] Tombol darurat dilepas");
  next.emergency = i.emergency;
  if (s && dailyBlocked(s, i.cfg) && prev.dayKey !== s.dayKey) {
    messages.push(`[RISIKO] Rugi harian mencapai batas ${pct(i.cfg.dailyLossLimit)}: posisi baru ditahan sampai besok`);
    next.dayKey = s.dayKey;
  }
  // peringatan dini pada dua pertiga batas, sekali per masa penilaian
  if (s && !s.killed && (s.maxDd ?? 0) >= (i.cfg.maxDrawdown * 2) / 3 && prev.ddKey !== String(s.tfSince)) {
    messages.push(`[RISIKO] Saldo sudah turun ${pct(s.maxDd!)} dari puncak. Bot berhenti total pada ${pct(i.cfg.maxDrawdown)}`);
    next.ddKey = String(s.tfSince);
  }
  // galat sesaat diabaikan; dilaporkan setelah 3 putaran berturut-turut
  next.errors = i.error ? (prev.errors ?? 0) + 1 : 0;
  if (next.errors >= 3 && !prev.errorSent) { messages.push(`[ERROR] ${i.error.slice(0, 300)}`); next.errorSent = true; }
  if (!i.error && prev.errorSent) { messages.push("[BOT] Pulih, berjalan normal lagi"); next.errorSent = false; }
  return { next, messages };
}

export interface WatchMemory { offline?: boolean; since?: number; sentAt?: number }
/** Pemantau terpisah: `beat` = waktu laporan terakhir bot (null bila belum pernah). */
export function watch(prev: WatchMemory, beat: number | null, now: number, startedAt: number, after = OFFLINE_AFTER): { next: WatchMemory; message: string | null } {
  const offline = now - (beat ?? startedAt) > after;
  if (offline) {
    if (prev.offline && now - (prev.sentAt ?? 0) < 6 * 3_600_000) return { next: prev, message: null };
    const since = prev.since ?? beat ?? startedAt;
    return { next: { offline: true, since, sentAt: now }, message: `[OFFLINE] Bot tidak melapor sejak ${Math.round((now - since) / 60_000)} menit lalu. Periksa server: docker compose ps` };
  }
  if (prev.offline) return { next: {}, message: `[ONLINE] Bot kembali melapor setelah ${Math.max(1, Math.round((now - (prev.since ?? now)) / 60_000))} menit` };
  return { next: {}, message: null };
}
