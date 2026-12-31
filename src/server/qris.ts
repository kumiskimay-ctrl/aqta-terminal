/**
 * Pembayaran QRIS statis dengan nominal unik. Nominal = harga paket + 1..999, tidak boleh sama di antara tagihan 24 jam,
 * sehingga notifikasi uang masuk menunjuk tepat satu tagihan. Aktif bila QRIS=1.
 */
import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { findPlan, grantDays, type Plan } from "./billing";
import { rDel, rGet, rIncrWindow, rMget, rSaddEx, rSetEx, rSmembers, rSrem } from "./redis";
import { hashEmail } from "./userStore";
import { parseIncomingAmount } from "@/lib/qrisParse";

export const qrisOn = () => process.env.QRIS === "1";
const TTL = 86_400;
const KEEP = 7 * TTL; // tagihan disimpan lebih lama agar admin masih bisa menyetujui pembayaran terlambat
const OPEN = "aqta:qris:open:v1";
const LAST = "aqta:qris:last:v1";
const invKey = (id: string) => `aqta:qris:inv:${id}:v1`;

export interface Invoice { id: string; email: string; plan: Plan["id"]; amount: number; at: number; status: "open" | "paid" | "rejected" }

export const expired = (i: Invoice, now = Date.now()) => now - i.at > TTL * 1000;

export async function getInvoice(id: string): Promise<Invoice | null> {
  const raw = /^[a-f0-9]{16}$/.test(id) ? await rGet(invKey(id)) : null;
  return raw ? (JSON.parse(raw) as Invoice) : null;
}

/** Satu tagihan terbuka per akun per paket; tekan dua kali tidak membuat nominal baru. */
export async function createInvoice(email: string, plan: Plan): Promise<Invoice> {
  const mine = `aqta:qris:user:${hashEmail(email)}:${plan.id}:v1`;
  const prev = await getInvoice((await rGet(mine)) ?? "");
  if (prev && prev.status === "open" && Date.now() - prev.at < (TTL - 3600) * 1000) return prev;
  for (let i = 0; i < 30; i++) {
    const amount = plan.price + randomInt(1, 1000);
    if ((await rIncrWindow(`aqta:qris:amt:${amount}:v1`, TTL)) !== 1) continue;
    const inv: Invoice = { id: randomBytes(8).toString("hex"), email: email.toLowerCase(), plan: plan.id, amount, at: Date.now(), status: "open" };
    await rSetEx(invKey(inv.id), JSON.stringify(inv), KEEP);
    await rSaddEx(OPEN, inv.id, KEEP);
    await rSetEx(mine, inv.id, TTL);
    return inv;
  }
  throw new Error("Nominal unik habis");
}

export async function openInvoices(): Promise<Invoice[]> {
  const ids = await rSmembers(OPEN);
  const rows = await rMget(ids.map(invKey));
  const out: Invoice[] = [];
  for (let i = 0; i < ids.length; i++) {
    if (!rows[i]) await rSrem(OPEN, ids[i]);
    else out.push(JSON.parse(rows[i]!) as Invoice);
  }
  return out.filter((v) => v.status === "open").sort((a, b) => b.at - a.at);
}

/** Setujui atau tolak sekali saja. false = sudah diproses atau tidak ada. */
export async function settle(id: string, action: "paid" | "rejected"): Promise<boolean> {
  const inv = await getInvoice(id);
  if (!inv || inv.status !== "open") return false;
  const claim = `aqta:qris:done:${id}:v1`;
  if ((await rIncrWindow(claim, KEEP)) !== 1) return false;
  try {
    if (action === "paid") await grantDays(inv.email, findPlan(inv.plan)!.days);
  } catch (e) {
    await rDel(claim).catch(() => {});
    throw e;
  }
  await rSetEx(invKey(id), JSON.stringify({ ...inv, status: action }), KEEP);
  await rSrem(OPEN, id);
  return true;
}

export function secretOk(given: string | null): boolean {
  const want = process.env.QRIS_NOTIFY_SECRET ?? "";
  if (want.length < 24 || !given) return false;
  const a = Buffer.from(given), b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface Seen { at: number; text: string; result: "aktif" | "tidak cocok" | "tidak dikenali" }
export const lastNotification = async (): Promise<Seen | null> => JSON.parse((await rGet(LAST)) ?? "null") as Seen | null;

export async function handleQrisText(text: string): Promise<Seen["result"]> {
  const amount = parseIncomingAmount(text);
  let result: Seen["result"] = "tidak dikenali";
  if (amount !== null) {
    const inv = (await openInvoices()).find((v) => v.amount === amount && !expired(v));
    result = inv && (await settle(inv.id, "paid")) ? "aktif" : "tidak cocok";
  }
  await rSetEx(LAST, JSON.stringify({ at: Date.now(), text: text.slice(0, 300), result } satisfies Seen), KEEP);
  return result;
}
