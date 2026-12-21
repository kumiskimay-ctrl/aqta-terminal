import type { NewsItem } from "./newsParse";
import { topicsOf } from "./newsParse";

/**
 * Parser murni untuk daftar pengumuman keterbukaan informasi IDX (idx.co.id, endpoint JSON publik tidak resmi).
 * Bentuk yang diharapkan: { Replies: [{ pengumuman: { Kode_Emiten, JudulPengumuman, TglPengumuman, PerihalPengumuman, Id2 }, attachments: [{ FullSavePath, IsAttachment }] }] }.
 */
const BASE = "https://www.idx.co.id";

type Reply = { pengumuman?: Record<string, unknown>; attachments?: Record<string, unknown>[] };
const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function parseIdxAnnouncements(body: unknown, known: Set<string>): NewsItem[] {
  const replies = (body as { Replies?: Reply[] })?.Replies;
  if (!Array.isArray(replies)) throw new Error("format respons IDX tidak dikenali");
  const out: NewsItem[] = [];
  for (const r of replies) {
    const p = r.pengumuman ?? {};
    const code = s(p.Kode_Emiten).toUpperCase().slice(0, 4);
    const judul = s(p.JudulPengumuman) || s(p.PerihalPengumuman);
    // Tanggal dari IDX berzona WIB tanpa penanda zona.
    const raw = s(p.TglPengumuman);
    const at = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(raw) ? raw : `${raw}+07:00`);
    if (!judul || !Number.isFinite(at)) continue;
    const att = (r.attachments ?? []).map((a) => s(a.FullSavePath)).filter(Boolean);
    const path = att[0];
    const link = path ? (/^https?:\/\//.test(path) ? path : `${BASE}${path.startsWith("/") ? "" : "/"}${path}`) : `${BASE}/id/perusahaan-tercatat/keterbukaan-informasi/#${s(p.Id2) || s(p.Id) || `${code}-${at}`}`;
    const title = code ? `${code}: ${judul}` : judul;
    const perihal = s(p.PerihalPengumuman);
    out.push({
      title,
      link,
      source: "IDX Keterbukaan Informasi",
      at,
      kind: "idx",
      code: code || undefined,
      tickers: code && known.has(code) ? [code] : [],
      topics: ["Keterbukaan IDX", ...topicsOf(`${judul} ${perihal}`)],
      summary: perihal && perihal !== judul ? perihal.slice(0, 600) : undefined,
    });
  }
  return out;
}

/** Tanggal YYYYMMDD menurut WIB, untuk parameter dateFrom/dateTo. */
export const wibYmd = (ms: number) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 10).replace(/-/g, "");
