/**
 * Langganan berbayar (Midtrans Snap). Mati secara bawaan: nyalakan dengan PAYWALL=1.
 * Masa aktif disimpan di Redis per hash email sesi, bukan dari input klien.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { hashEmail } from "./userStore";
import { rDel, rGet, rIncrWindow, rSet, rSetEx } from "./redis";
import { isAdmin } from "./users";

const DAY = 86_400_000;

export const paywallOn = () => process.env.PAYWALL === "1";
/** Akun yang selalu boleh masuk tanpa membayar. Hanya email persis dari env FREE_EMAILS (koma), bukan dari data pengguna. */
export const isFree = (email: string | null | undefined): boolean =>
  !!email && (process.env.FREE_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean).includes(email.toLowerCase());
/** Harga ditentukan server; klien hanya mengirim id paket. */
export const PLANS = [
  { id: "1b", label: "1 bulan", days: 30, price: 50_000 },
  { id: "3b", label: "3 bulan", days: 90, price: 130_000 },
  { id: "6b", label: "6 bulan", days: 180, price: 250_000 },
] as const;
export type Plan = (typeof PLANS)[number];
export const findPlan = (id: unknown): Plan | undefined => PLANS.find((p) => p.id === id);
export const paymentReady = () => !!process.env.MIDTRANS_SERVER_KEY;

const paidKey = (email: string) => `aqta:user:${hashEmail(email)}:paid_until:v1`;
const orderKey = (id: string) => `aqta:order:${id}:v1`;

export async function paidUntil(email: string): Promise<number> {
  return Number((await rGet(paidKey(email))) ?? 0);
}

/** Tambah masa aktif mulai dari sisa masa aktif (atau sekarang). */
export async function grantDays(email: string, days: number): Promise<number> {
  const until = Math.max(Date.now(), await paidUntil(email)) + days * DAY;
  await rSet(paidKey(email), String(until));
  cache.delete(email.toLowerCase());
  return until;
}

/** Cache per proses agar tidak memanggil Redis di setiap permintaan. */
const cache = new Map<string, { until: number; at: number }>();
/** Berapa lama hasil cek status bayar dipakai ulang per proses. Aktif: 10 menit. Belum aktif: 20 detik (cukup cepat untuk terasa setelah bayar, cukup jarang agar ribuan pengguna gratis tidak membanjiri Redis). */
export const POS_TTL_MS = 600_000;
export const NEG_TTL_MS = 20_000;
export const accessFresh = (hit: { until: number; at: number } | undefined, now: number): boolean =>
  !!hit && now - hit.at < (hit.until > now ? POS_TTL_MS : NEG_TTL_MS);

const inflight = new Map<string, Promise<number>>();

/** "unknown" = status bayar tidak bisa dipastikan (Redis gagal dan belum pernah dicek di instance ini). Jangan dianggap aktif. */
export async function accessState(email: string): Promise<"yes" | "no" | "unknown"> {
  if (isAdmin(email) || isFree(email)) return "yes";
  const k = email.toLowerCase();
  const now = Date.now();
  const hit = cache.get(k);
  if (accessFresh(hit, now)) return hit!.until > now ? "yes" : "no";
  try {
    // Permintaan bersamaan dari akun yang sama (satu halaman memicu belasan API) berbagi satu pembacaan Redis.
    let p = inflight.get(k);
    if (!p) { p = paidUntil(email).finally(() => inflight.delete(k)); inflight.set(k, p); }
    const until = await p;
    if (cache.size > 5000) cache.clear();
    cache.set(k, { until, at: Date.now() });
    return until > now ? "yes" : "no";
  } catch {
    // Redis sakit: pelanggan yang statusnya pernah diketahui tetap dilayani sampai masa berlakunya; yang tidak diketahui tidak diloloskan.
    return hit ? (hit.until > now ? "yes" : "no") : "unknown";
  }
}

export async function hasAccess(email: string): Promise<boolean> {
  return (await accessState(email)) === "yes";
}

interface Order { email: string; amount: number; days: number; at: number }

export async function createCheckout(email: string, plan: Plan, finishUrl: string): Promise<string> {
  const id = `aq-${Date.now().toString(36)}-${randomBytes(6).toString("hex")}`;
  const order: Order = { email: email.toLowerCase(), amount: plan.price, days: plan.days, at: Date.now() };
  await rSetEx(orderKey(id), JSON.stringify(order), 90 * 86_400);
  const host = process.env.MIDTRANS_PRODUCTION === "1" ? "https://app.midtrans.com" : "https://app.sandbox.midtrans.com";
  const res = await fetch(`${host}/snap/v1/transactions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      authorization: `Basic ${Buffer.from(`${process.env.MIDTRANS_SERVER_KEY}:`).toString("base64")}`,
    },
    body: JSON.stringify({ transaction_details: { order_id: id, gross_amount: order.amount }, customer_details: { email: order.email }, callbacks: { finish: finishUrl } }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await res.json().catch(() => null)) as { redirect_url?: string } | null;
  if (!res.ok || !body?.redirect_url) throw new Error(`Midtrans menjawab ${res.status}`);
  return body.redirect_url;
}

/** Proses notifikasi Midtrans. Mengembalikan status HTTP; galat Redis dilempar agar Midtrans mengirim ulang. */
export async function handleNotification(n: Record<string, unknown>): Promise<number> {
  const s = (k: string) => (typeof n[k] === "string" ? (n[k] as string) : "");
  const secret = process.env.MIDTRANS_SERVER_KEY;
  if (!secret) return 503;
  const want = Buffer.from(createHash("sha512").update(s("order_id") + s("status_code") + s("gross_amount") + secret).digest("hex"));
  const given = Buffer.from(s("signature_key"));
  if (given.length !== want.length || !timingSafeEqual(given, want)) return 403;

  const status = s("transaction_status");
  const paid = (status === "settlement" || status === "capture") && (!s("fraud_status") || s("fraud_status") === "accept");
  if (!paid) return 200;

  const raw = await rGet(orderKey(s("order_id")));
  if (!raw) return 200; // bukan pesanan aplikasi ini (mis. tombol tes di dasbor Midtrans)
  const order = JSON.parse(raw) as Order;
  if (Number(s("gross_amount")) !== order.amount) return 400;

  // Satu pesanan hanya menambah masa aktif sekali, walau notifikasi dikirim berulang.
  const claim = `${orderKey(s("order_id"))}:done`;
  if ((await rIncrWindow(claim, 90 * 86_400)) !== 1) return 200;
  try {
    await grantDays(order.email, order.days);
  } catch (e) {
    await rDel(claim).catch(() => {});
    throw e;
  }
  return 200;
}
