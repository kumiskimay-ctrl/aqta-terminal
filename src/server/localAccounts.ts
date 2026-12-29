import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { rGet, rIncrBy, rSet } from "./redis";

/**
 * Akun situs (ID + kata sandi) untuk pelanggan yang tidak mau memakai Google.
 * - Identitas internal: `id@akun.aquantcore.com`. Domain ini bukan milik penyedia email mana pun, jadi tidak bisa menabrak
 *   akun Google siapa pun dan tidak butuh pengiriman email. Seluruh sistem lain (langganan, penangguhan, preferensi) memakai identitas ini apa adanya.
 * - Kata sandi hanya disimpan sebagai hash scrypt dengan salt acak. Tidak ada fitur lupa kata sandi lewat email (tidak ada email nyata).
 */
export const LOCAL_DOMAIN = "akun.aquantcore.com";
const TEN_YEARS = 10 * 365 * 86_400;

const RESERVED = new Set(["admin", "administrator", "root", "support", "aquant", "aquantcore", "aquantlabs", "official", "cs", "system", "test"]);

export const isLocalIdentity = (email: string | null | undefined): boolean => !!email && email.toLowerCase().endsWith(`@${LOCAL_DOMAIN}`);
export const identityOf = (username: string): string => `${username}@${LOCAL_DOMAIN}`;

/** ID: 4 sampai 24 karakter, huruf kecil, angka, titik, garis bawah, strip. Dikembalikan dalam huruf kecil, atau pesan galat. */
export function checkUsername(raw: unknown): { ok: true; username: string } | { ok: false; error: string } {
  const u = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!/^[a-z0-9][a-z0-9._-]{3,23}$/.test(u)) return { ok: false, error: "ID harus 4 sampai 24 karakter: huruf, angka, titik, garis bawah, atau strip." };
  if (/[._-]{2,}/.test(u) || /[._-]$/.test(u)) return { ok: false, error: "ID tidak boleh berakhir atau berisi dua tanda baca berurutan." };
  if (RESERVED.has(u)) return { ok: false, error: "ID ini tidak tersedia." };
  return { ok: true, username: u };
}

const COMMON = new Set(["password", "password1", "12345678", "123456789", "1234567890", "qwerty123", "11111111", "iloveyou", "kata sandi", "katasandi", "admin123", "aquantcore"]);
export function checkPassword(raw: unknown, username: string): string | null {
  const p = typeof raw === "string" ? raw : "";
  if (p.length < 8) return "Kata sandi minimal 8 karakter.";
  if (p.length > 100) return "Kata sandi terlalu panjang (maksimal 100 karakter).";
  if (COMMON.has(p.toLowerCase()) || p.toLowerCase() === username) return "Kata sandi terlalu mudah ditebak. Pilih yang lain.";
  if (/^(.)\1+$/.test(p)) return "Kata sandi terlalu mudah ditebak. Pilih yang lain.";
  return null;
}

const scrypt = (pw: string, salt: Buffer, len: number) =>
  new Promise<Buffer>((res, rej) => scryptCb(pw, salt, len, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? rej(e) : res(k))));

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(pw.normalize("NFKC"), salt, 32);
  return `s1$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function verifyHash(pw: string, stored: string): Promise<boolean> {
  const [v, s, k] = stored.split("$");
  if (v !== "s1" || !s || !k) return false;
  const want = Buffer.from(k, "base64url");
  const got = await scrypt(pw.normalize("NFKC"), Buffer.from(s, "base64url"), want.length);
  return got.length === want.length && timingSafeEqual(got, want);
}

const acctKey = (u: string) => `aqta:acct:${u}:v1`;
const claimKey = (u: string) => `aqta:acctclaim:${u}:v1`;

interface Account { hash: string; createdAt: number }

/** Daftarkan akun baru. Nama diklaim secara atomik (penghitung) supaya dua pendaftar bersamaan tidak bisa mendapat ID yang sama. */
export async function registerAccount(username: string, password: string): Promise<"ok" | "taken"> {
  const claim = await rIncrBy(claimKey(username), 1, TEN_YEARS);
  if (claim > 1) return "taken";
  const acct: Account = { hash: await hashPassword(password), createdAt: Date.now() };
  await rSet(acctKey(username), JSON.stringify(acct));
  return "ok";
}

const DUMMY = hashPassword("dummy-password-for-timing");

/** Cek ID dan kata sandi. Waktu proses dibuat sama baik ID ada maupun tidak, supaya daftar ID tidak bisa ditebak dari waktu respons. */
export async function verifyAccount(username: string, password: string): Promise<boolean> {
  const raw = await rGet(acctKey(username));
  if (!raw) {
    await verifyHash(password, await DUMMY).catch(() => false);
    return false;
  }
  try {
    const a = JSON.parse(raw) as Account;
    return await verifyHash(password, a.hash);
  } catch {
    return false;
  }
}
