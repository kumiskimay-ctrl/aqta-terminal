import { timingSafeEqual } from "node:crypto";

/** Penjadwal mengirim `Authorization: Bearer <CRON_SECRET>`. Tanpa CRON_SECRET semua permintaan ditolak. */
export function cronAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return given.length === want.length && timingSafeEqual(given, want);
}
