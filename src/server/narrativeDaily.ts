/**
 * Narrative vs Reality otomatis, dihitung 1x per hari oleh /api/cron/narrative.
 * Tanpa LLM: biaya token nol. Hemat juga di sisi jaringan:
 *  - dokumen dibaca sekali per URL (ringkasan kalimat bertema disimpan 400 hari, teks penuh tidak disimpan)
 *  - satu dokumen dipakai untuk kelima tema sekaligus
 *  - hasil per emiten dilewati bila sudah dihitung hari ini
 */
import { createHash } from "node:crypto";
import { extractText, getDocumentProxy } from "unpdf";
import { parseIdxAnnouncements, wibYmd } from "@/lib/stocks/idxParse";
import { median } from "@/lib/stocks/market";
import { THEMES, type ThemeId } from "@/lib/stocks/narrative";
import { buildEvidence, digestPages, docKind, type DocDigest, type StoredNarrative } from "@/lib/stocks/narrativeAuto";
import type { NewsItem } from "@/lib/stocks/newsParse";
import type { IdxRow } from "@/app/api/idx/route";
import { wibDate } from "./ai/config";
import { rGet, rSadd, rSetEx, rSmembers } from "./redis";

const THEME_IDS = Object.keys(THEMES) as ThemeId[];
const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 24);
export const KEY = {
  watch: "aqta:narr:watch:v1",
  hits: "aqta:narr:hits:v1",
  res: (code: string) => `aqta:narr:res:v1:${code}`,
  doc: (url: string) => `aqta:narr:doc:v1:${sha(url)}`,
};
const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const IDX_REFERER = "https://www.idx.co.id/id/perusahaan-tercatat/keterbukaan-informasi/";
const KEYWORDS = ["Laporan Tahunan", "Paparan Publik", "Laporan Keuangan"];
const MAX_PDF = 20 * 1024 * 1024;
const DAY = 86_400;

export const validCode = (c: string) => /^[A-Z]{4}$/.test(c);

export async function readResult(code: string): Promise<StoredNarrative | null> {
  const raw = await rGet(KEY.res(code)).catch(() => null);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredNarrative;
  } catch {
    return null;
  }
}

export const enqueue = (code: string) => rSadd(KEY.watch, code).catch(() => undefined);

// ---------- jumlah berita bertema, diakumulasi harian (RSS hanya menyimpan berita terbaru) ----------

type HitMap = Record<string, Record<string, number>>;

export async function accumulateHits(items: NewsItem[]): Promise<HitMap> {
  let map: HitMap = {};
  try {
    map = JSON.parse((await rGet(KEY.hits).catch(() => null)) ?? "{}") as HitMap;
  } catch {
    map = {};
  }
  const cutoff = Date.now() - 30 * DAY * 1000;
  for (const [k, v] of Object.entries(map)) {
    for (const [id, at] of Object.entries(v)) if (at < cutoff) delete v[id];
    if (!Object.keys(v).length) delete map[k];
  }
  for (const it of items) {
    const text = `${it.title} ${it.summary ?? ""}`;
    const codes = new Set([...it.tickers, ...(it.code ? [it.code] : [])].filter(validCode));
    if (!codes.size) continue;
    const id = sha(it.link);
    for (const t of THEME_IDS) if (THEMES[t].re.test(text)) for (const c of codes) (map[`${c}:${t}`] ??= {})[id] = it.at;
  }
  await rSetEx(KEY.hits, JSON.stringify(map), 45 * DAY).catch(() => undefined);
  return map;
}

export async function universe(hits: HitMap, max: number): Promise<string[]> {
  const fromEnv = (process.env.NARRATIVE_WATCH ?? "").split(",").map((s) => s.trim().toUpperCase());
  const queued = await rSmembers(KEY.watch).catch(() => [] as string[]);
  const fromNews = Object.keys(hits).map((k) => k.split(":")[0]);
  return [...new Set([...fromEnv, ...queued, ...fromNews])].filter(validCode).slice(0, max);
}

function excess3m(rows: IdxRow[], code: string): number | null {
  const row = rows.find((r) => r.code === code);
  if (!row || row.m3 == null || !row.sector) return null;
  const peers = rows.filter((r) => r.sector === row.sector && r.m3 != null).map((r) => r.m3 as number);
  const m = median(peers);
  return m == null ? null : row.m3 - m;
}

// ---------- dokumen IDX ----------

/** Ambil dari idx.co.id: lewat perantara (IDX_RELAY_URL/IDX_RELAY_KEY, sama seperti fitur berita) bila ada, cadangan langsung. */
async function idxFetch(url: string, accept: string, timeoutMs: number): Promise<Response> {
  const relay = process.env.IDX_RELAY_URL;
  const direct = () => fetch(url, { headers: { "user-agent": BROWSER_UA, accept, "accept-language": "id-ID,id;q=0.9", referer: IDX_REFERER }, cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
  const viaRelay = () => fetch(`${relay}?u=${encodeURIComponent(url)}`, { headers: { "x-relay-key": process.env.IDX_RELAY_KEY ?? "" }, cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
  let res = relay ? await viaRelay() : await direct();
  if (!res.ok && relay) res = await direct();
  return res;
}

async function idxList(code: string, keyword: string): Promise<NewsItem[]> {
  const base = process.env.IDX_ANN_URL || "https://www.idx.co.id/primary/ListedCompany/GetAnnouncement";
  if (base === "off") return [];
  const now = Date.now();
  const url = `${base}?kodeEmiten=${code}&emitenType=*&indexFrom=0&pageSize=10&dateFrom=${wibYmd(now - 600 * DAY * 1000)}&dateTo=${wibYmd(now)}&lang=id&keyword=${encodeURIComponent(keyword)}`;
  const res = await idxFetch(url, "application/json, text/plain, */*", 15_000);
  if (!res.ok) throw new Error(`daftar pengumuman ${code} menjawab ${res.status}`);
  return parseIdxAnnouncements(await res.json(), new Set([code])).filter((i) => i.code === code);
}

/** Dokumen terbaru per jenis (laporan tahunan, laporan keuangan, paparan publik), hanya PDF di idx.co.id. */
export function pickDocs(items: NewsItem[]): NewsItem[] {
  const best = new Map<string, NewsItem>();
  for (const i of items) {
    const kind = docKind(i.title);
    if (kind === "lain" || !/\.pdf(\?|$)/i.test(i.link) || !i.link.startsWith("https://www.idx.co.id/")) continue;
    if (/iklan|ringkasan|undangan|panggilan|bukti/i.test(i.title)) continue;
    const cur = best.get(kind);
    if (!cur || i.at > cur.at) best.set(kind, i);
  }
  return [...best.values()];
}

async function pdfPages(url: string): Promise<string[]> {
  if (!url.startsWith("https://www.idx.co.id/")) throw new Error("alamat dokumen bukan idx.co.id");
  const res = await idxFetch(url, "application/pdf,*/*", 30_000);
  if (!res.ok) throw new Error(`unduh dokumen menjawab ${res.status}`);
  if (Number(res.headers.get("content-length") ?? 0) > MAX_PDF) throw new Error("dokumen lebih dari 20 MB");
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length > MAX_PDF) throw new Error("dokumen lebih dari 20 MB");
  if (String.fromCharCode(...buf.slice(0, 5)) !== "%PDF-") throw new Error("berkas bukan PDF");
  const pdf = await getDocumentProxy(buf);
  const { text } = await extractText(pdf, { mergePages: false });
  return text;
}

type Cached = DocDigest | { failed: string };

/** Ringkasan dokumen dari cache; bila belum ada, baca PDF (sekali saja). Kembalikan null bila waktu tidak cukup. */
async function digestOf(doc: NewsItem, deadline: number): Promise<DocDigest | { error: string } | null> {
  const hit = await rGet(KEY.doc(doc.link)).catch(() => null);
  if (hit) {
    const c = JSON.parse(hit) as Cached;
    return "failed" in c ? { error: c.failed } : c;
  }
  if (Date.now() + 40_000 > deadline) return null;
  try {
    const pages = await Promise.race([pdfPages(doc.link), new Promise<never>((_, rej) => setTimeout(() => rej(new Error("membaca dokumen terlalu lama")), 35_000))]);
    const d = digestPages({ url: doc.link, title: doc.title, at: doc.at }, pages);
    if (d.chars < 500) throw new Error("tidak ada teks di PDF (kemungkinan hasil pindai)");
    await rSetEx(KEY.doc(doc.link), JSON.stringify(d), 400 * DAY).catch(() => undefined);
    return d;
  } catch (e) {
    const error = e instanceof Error ? e.message : "gagal";
    await rSetEx(KEY.doc(doc.link), JSON.stringify({ failed: error }), 2 * DAY).catch(() => undefined);
    return { error };
  }
}

export interface RunCtx { deadline: number; hits: HitMap; rows: IdxRow[] }

export async function processTicker(code: string, ctx: RunCtx): Promise<{ partial: boolean; parsed: number; errors: string[] }> {
  const errors: string[] = [];
  const lists = await Promise.allSettled(KEYWORDS.map((k) => idxList(code, k)));
  const items: NewsItem[] = [];
  for (const l of lists) {
    if (l.status === "fulfilled") items.push(...l.value);
    else errors.push(l.reason instanceof Error ? l.reason.message : "daftar pengumuman gagal");
  }
  const picks = pickDocs([...new Map(items.map((i) => [i.link, i])).values()]);
  const digests: DocDigest[] = [];
  let partial = false;
  let parsed = 0;
  for (const p of picks) {
    const before = await rGet(KEY.doc(p.link)).catch(() => null);
    const d = await digestOf(p, ctx.deadline);
    if (d === null) {
      partial = true;
      continue;
    }
    if ("error" in d) errors.push(`${p.title}: ${d.error}`);
    else {
      digests.push(d);
      if (!before) parsed++;
    }
  }
  const themes = Object.fromEntries(THEME_IDS.map((t) => [t, buildEvidence(t, digests)])) as StoredNarrative["themes"];
  const news30d = Object.fromEntries(THEME_IDS.map((t) => [t, Object.keys(ctx.hits[`${code}:${t}`] ?? {}).length])) as Record<ThemeId, number>;
  const stored: StoredNarrative = {
    date: wibDate(),
    at: Date.now(),
    complete: !partial,
    docs: digests.map((d) => ({ title: d.title, url: d.url, kind: d.kind, year: d.year, at: d.at, pages: d.pages, chars: d.chars })),
    errors: errors.slice(0, 6),
    themes,
    signals: { news30d, excess3m: excess3m(ctx.rows, code) },
  };
  await rSetEx(KEY.res(code), JSON.stringify(stored), 45 * DAY);
  return { partial, parsed, errors };
}
