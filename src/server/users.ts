import { hashEmail } from "./userStore";
import { rDel, rGet, rHeal, rIncrWindow, rMget, rSadd, rSet, rSmembers, rSrem } from "./redis";

/** Profil, peran, penangguhan akun, dan pembatasan laju. */
export interface Profile {
  email: string;
  name: string;
  picture?: string;
  firstSeen: number;
  lastSeen: number;
  logins: number;
}
export type Role = "admin" | "user";

const USERS = "aqta:users:v1";
const profileKey = (email: string) => `aqta:user:${hashEmail(email)}:profile:v1`;
const blockKey = (email: string) => `aqta:user:${hashEmail(email)}:blocked:v1`;

/** Admin hanya ditentukan lewat env ADMIN_EMAILS (koma). Tidak bisa dinaikkan lewat data pengguna. */
export function roleOf(email: string | null | undefined): Role {
  if (!email) return "user";
  const list = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return list.includes(email.toLowerCase()) ? "admin" : "user";
}
export const isAdmin = (email: string | null | undefined): boolean => roleOf(email) === "admin";

export async function recordLogin(p: { email: string; name: string; picture?: string }): Promise<Profile> {
  const prev = await rGet(profileKey(p.email)).then((r) => (r ? (JSON.parse(r) as Profile) : null)).catch(() => null);
  const now = Date.now();
  const next: Profile = { email: p.email.toLowerCase(), name: p.name, picture: p.picture, firstSeen: prev?.firstSeen ?? now, lastSeen: now, logins: (prev?.logins ?? 0) + 1 };
  await rSet(profileKey(p.email), JSON.stringify(next));
  await rSadd(USERS, hashEmail(p.email));
  return next;
}

export async function listProfiles(): Promise<(Profile & { blocked: boolean; role: Role })[]> {
  const ids = await rSmembers(USERS);
  const profs = await rMget(ids.map((id) => `aqta:user:${id}:profile:v1`));
  const blocks = await rMget(ids.map((id) => `aqta:user:${id}:blocked:v1`));
  const out: (Profile & { blocked: boolean; role: Role })[] = [];
  profs.forEach((raw, i) => {
    if (!raw) return;
    const p = JSON.parse(raw) as Profile;
    out.push({ ...p, blocked: blocks[i] === "1", role: roleOf(p.email) });
  });
  return out.sort((a, b) => b.lastSeen - a.lastSeen);
}

const BLOCKED_SET = "aqta:blocked:set:v1";
const BLOCKED_INIT = "aqta:blocked:init:v1";

export async function setBlocked(email: string, blocked: boolean): Promise<void> {
  if (blocked) { await rSet(blockKey(email), "1"); await rSadd(BLOCKED_SET, hashEmail(email)); }
  else { await rDel(blockKey(email)); await rSrem(BLOCKED_SET, hashEmail(email)); }
  cache.delete(email.toLowerCase());
  blockedSet = null;
}

/**
 * Daftar akun ditangguhkan dimuat sekaligus (1 perintah Redis per instance per jeda cache), bukan satu GET per pengguna,
 * sehingga ribuan pengguna tidak menambah beban Redis. Sekali jalan, akun yang ditangguhkan sebelum daftar ini ada ikut dipindahkan.
 */
let blockedSet: { at: number; ids: Set<string> } | null = null;
async function loadBlockedSet(): Promise<Set<string>> {
  if (blockedSet && Date.now() - blockedSet.at < blockCacheMs()) return blockedSet.ids;
  try {
    if (!(await rGet(BLOCKED_INIT))) {
      const ids = await rSmembers(USERS);
      const flags = await rMget(ids.map((id) => `aqta:user:${id}:blocked:v1`));
      for (let i = 0; i < ids.length; i++) if (flags[i] === "1") await rSadd(BLOCKED_SET, ids[i]);
      await rSet(BLOCKED_INIT, "1");
    }
    blockedSet = { at: Date.now(), ids: new Set(await rSmembers(BLOCKED_SET)) };
  } catch {
    blockedSet = { at: Date.now() - blockCacheMs() + 5_000, ids: blockedSet?.ids ?? new Set() }; // Redis sakit: pakai daftar lama, coba lagi 5 detik
  }
  return blockedSet.ids;
}

/** Cek penangguhan dengan cache per proses (bawaan 60 detik, BLOCK_CACHE_SECONDS) agar tidak memanggil Redis di setiap permintaan. Penangguhan berlaku paling lambat sebesar jeda ini. */
const blockCacheMs = () => (Number(process.env.BLOCK_CACHE_SECONDS) >= 0 ? Number(process.env.BLOCK_CACHE_SECONDS) : 60) * 1000;
const cache = new Map<string, { at: number; blocked: boolean }>();
export async function isBlocked(email: string): Promise<boolean> {
  return (await loadBlockedSet()).has(hashEmail(email));
}

/** Pembatas laju lintas-instance (Redis) untuk jalur sensitif seperti login. */
export async function limited(bucket: string, id: string, max: number, windowSec: number): Promise<boolean> {
  try {
    const n = await rIncrWindow(`aqta:rl:${bucket}:${id}`, windowSec);
    if (n > max && n % 10 !== 0) await rHeal(`aqta:rl:${bucket}:${id}`, windowSec); // kunci macet tanpa TTL: sembuhkan sekarang
    return n > max;
  } catch {
    return false; // Redis mati: jangan mengunci pengguna sah
  }
}

/** Pembatas laju per proses (murah, tanpa Redis) untuk API umum. */
const local = new Map<string, { n: number; reset: number }>();
export function limitedLocal(id: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const e = local.get(id);
  if (!e || e.reset < now) {
    if (local.size > 5000) local.clear();
    local.set(id, { n: 1, reset: now + windowMs });
    return false;
  }
  e.n += 1;
  return e.n > max;
}
