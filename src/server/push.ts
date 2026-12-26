import { createHash } from "node:crypto";
import { sendNotification, setVapidDetails } from "web-push";
import { rDel, rGet, rSadd, rSet, rSmembers, rMget, rSrem } from "./redis";

/** Hanya layanan push milik browser yang boleh dihubungi server. Tanpa ini, pengguna mana pun bisa menyuruh server mengirim POST ke host pilihannya (SSRF). */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /^web\.push\.apple\.com$/, /(^|\.)push\.apple\.com$/];
export function isPushEndpoint(raw: unknown): raw is string {
  if (typeof raw !== "string" || raw.length > 600) return false;
  let u: URL;
  try { u = new URL(raw); } catch { return false; }
  return u.protocol === "https:" && !u.username && !u.password && (u.port === "" || u.port === "443") && PUSH_HOSTS.some((r) => r.test(u.hostname));
}
export const MAX_SUBS_PER_OWNER = 5;
const ownerKey = (o: string) => `aqta:push:own:${createHash("sha256").update(o.toLowerCase()).digest("hex").slice(0, 24)}`;

/** Notifikasi latar belakang (Web Push). Satu langganan per perangkat; preferensi dan alert harga disimpan di server. */
export interface PushPrefs {
  whale: { on: boolean; minUsd: number };
  positions: { on: boolean; minUsd: number };
  buzz: { on: boolean };
}
export interface PushAlert { id: number; coin: string; dir: "above" | "below"; price: number }
export interface PushSub {
  sub: { endpoint: string; keys: { p256dh: string; auth: string } };
  prefs: PushPrefs;
  alerts: PushAlert[];
  seen: { whaleT: number; posT: number; buzzAt: number; last: Record<string, number>; day?: { d: string; whale: number; buzz: number } };
  created: number;
  /** Email pemilik, agar notifikasi berhenti saat langganan habis. */
  owner?: string;
}

const SET = "aqta:push:subs:v1";
const key = (h: string) => `aqta:push:sub:v1:${h}`;
export const hashOf = (endpoint: string) => createHash("sha256").update(endpoint).digest("hex").slice(0, 32);

export const vapidReady = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
function init() {
  setVapidDetails(process.env.VAPID_SUBJECT || "https://aquant-core.vercel.app", process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
}

const num = (v: unknown, d: number, lo: number, hi: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

export function cleanPrefs(p: unknown): PushPrefs {
  const o = (p ?? {}) as Record<string, Record<string, unknown>>;
  return {
    whale: { on: !!o.whale?.on, minUsd: num(o.whale?.minUsd, 5_000_000, 1_000_000, 1e9) },
    positions: { on: !!o.positions?.on, minUsd: num(o.positions?.minUsd, 5_000_000, 1_000_000, 1e9) },
    buzz: { on: !!o.buzz?.on },
  };
}
export function cleanAlerts(a: unknown): PushAlert[] {
  if (!Array.isArray(a)) return [];
  return a.slice(0, 50).flatMap((x) => {
    const r = x as Partial<PushAlert> & { hit?: number };
    const coin = String(r.coin ?? "").toUpperCase();
    if (r.hit || !/^[A-Z0-9]{1,15}$/.test(coin) || (r.dir !== "above" && r.dir !== "below") || !Number.isFinite(Number(r.price))) return [];
    return [{ id: Number(r.id) || Date.now(), coin, dir: r.dir, price: Number(r.price) }];
  });
}

/** Penolakan yang aman ditampilkan ke pelanggan (bukan galat sistem). */
export class PushRejected extends Error {}

export async function upsertSub(sub: PushSub["sub"], prefs: PushPrefs, alerts: PushAlert[], owner?: string): Promise<void> {
  const h = hashOf(sub.endpoint);
  if (!isPushEndpoint(sub.endpoint)) throw new PushRejected("endpoint push tidak diizinkan");
  const old = await rGet(key(h));
  const prev = old ? (JSON.parse(old) as PushSub) : null;
  const now = Date.now();
  const who = owner ?? prev?.owner;
  if (who && !prev) {
    const own = await rSmembers(ownerKey(who)).catch(() => [] as string[]);
    if (own.length >= MAX_SUBS_PER_OWNER) throw new PushRejected("Batas perangkat untuk notifikasi sudah tercapai.");
  }
  if (who) await rSadd(ownerKey(who), h);
  const rec: PushSub = {
    sub, prefs, alerts,
    seen: prev?.seen ?? { whaleT: now, posT: now, buzzAt: now, last: {} },
    created: prev?.created ?? now,
    owner: owner ?? prev?.owner,
  };
  await rSet(key(h), JSON.stringify(rec));
  await rSadd(SET, h);
}
export async function removeSub(endpoint: string): Promise<void> { const h = hashOf(endpoint); const raw = await rGet(key(h)).catch(() => null); const o = raw ? (JSON.parse(raw) as PushSub).owner : undefined; if (o) await rSrem(ownerKey(o), h).catch(() => {}); await rDel(key(h)); await rSrem(SET, h).catch(() => {}); }
export async function loadSub(h: string): Promise<PushSub | null> { const r = await rGet(key(h)); return r ? (JSON.parse(r) as PushSub) : null; }
export async function saveSub(h: string, rec: PushSub): Promise<void> { await rSet(key(h), JSON.stringify(rec)); }

export async function loadSubs(): Promise<[string, PushSub][]> {
  const hs = await rSmembers(SET).catch(() => [] as string[]);
  if (!hs.length) return [];
  const raws = await rMget(hs.map(key));
  const out: [string, PushSub][] = [];
  raws.forEach((r, i) => { if (r) out.push([hs[i], JSON.parse(r) as PushSub]); });
  return out;
}

/** Kirim satu notifikasi. Mengembalikan false bila langganan sudah mati (harus dihapus). */
export async function sendPush(s: PushSub, payload: { title: string; body: string; url: string; tag: string }): Promise<boolean> {
  init();
  if (!isPushEndpoint(s.sub.endpoint)) return false; // langganan lama dengan host tak dikenal dibuang
  try { await sendNotification(s.sub, JSON.stringify(payload), { TTL: 3600, urgency: "normal", timeout: 8000 }); return true; }
  catch (e) { const code = (e as { statusCode?: number }).statusCode; if (code === 404 || code === 410) return false; return true; }
}

/** Seperti sendPush tetapi mengembalikan hasil asli dari layanan push browser (untuk diagnosis). */
export async function sendPushDetailed(s: PushSub, payload: { title: string; body: string; url: string; tag: string }): Promise<{ ok: boolean; dead: boolean; status: number | null; detail: string }> {
  init();
  if (!isPushEndpoint(s.sub.endpoint)) return { ok: false, dead: true, status: null, detail: "host tidak diizinkan" };
  try {
    const r = await sendNotification(s.sub, JSON.stringify(payload), { TTL: 3600, urgency: "high", timeout: 8000 });
    return { ok: r.statusCode >= 200 && r.statusCode < 300, dead: false, status: r.statusCode, detail: "" };
  } catch (e) {
    const x = e as { statusCode?: number; body?: string; message?: string };
    const code = x.statusCode ?? null;
    return { ok: false, dead: code === 404 || code === 410, status: code, detail: String(x.body || x.message || "").slice(0, 200) };
  }
}
