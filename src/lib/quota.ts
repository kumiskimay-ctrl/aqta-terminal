/** Peringatan dini kuota perintah Upstash. Batas harian diisi pemilik lewat env karena tiap paket berbeda. */
export function quotaProblem(used: number | null, limitRaw: string | undefined, warnAt = 0.8): string | null {
  const limit = Number(limitRaw);
  if (used == null || !Number.isFinite(limit) || limit <= 0) return null;
  const r = used / limit;
  if (r < warnAt) return null;
  return `Perintah Redis hari ini ${used.toLocaleString("id-ID")} dari batas ${limit.toLocaleString("id-ID")} (${Math.round(r * 100)}%).`;
}
