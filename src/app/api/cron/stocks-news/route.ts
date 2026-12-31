import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import { cronAuthorized } from "@/server/cronAuth";
import { KNOWN } from "@/server/ai/packets";
import { ensureAnalyses, getAnalyses } from "@/server/ai/newsBatch";
import { rGet, rSet } from "@/server/redis";
import { IMPORTANT_TOPICS } from "@/lib/stocks/newsAi";
import { stockNews } from "@/server/stockNews";

/**
 * Pemeriksaan berita berkala. Menghangatkan cache, menghitung artikel baru, dan menandai yang material.
 * Juga menjalankan analisis AI otomatis untuk berita yang belum dianalisis (batch, dihemat oleh anggaran/kuota harian).
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MATERIAL = new Set(IMPORTANT_TOPICS);
const id = (l: string) => createHash("sha256").update(l).digest("hex").slice(0, 12);

export async function GET(req: NextRequest) {
  if (!cronAuthorized(req)) return Response.json({ error: "Tidak diizinkan." }, { status: 401 });
  const n = await stockNews(KNOWN);
  if (!n.items.length) return Response.json({ status: "error", sources: n.sources }, { status: 502 });
  const seen = new Set<string>(JSON.parse((await rGet("aqta:news:seen:v1").catch(() => null)) ?? "[]") as string[]);
  const fresh = n.items.filter((i) => !seen.has(id(i.link)));
  const material = fresh.filter((i) => i.topics.some((t) => MATERIAL.has(t)));
  await rSet("aqta:news:seen:v1", JSON.stringify([...new Set([...n.items.map((i) => id(i.link)), ...seen])].slice(0, 400)));
  const run = await ensureAnalyses(n.items, { maxBatches: 4, force: true }).catch((e) => ({ batches: 0, analyzed: 0, skipped: e instanceof Error ? e.message : "gagal" }));
  const st = (await getAnalyses(n.items)).status;
  const summary = { ai: { ...run, ...st }, at: Date.now(), total: n.items.length, newCount: fresh.length, materialCount: material.length, material: material.slice(0, 10).map((i) => ({ title: i.title, source: i.source, topics: i.topics, tickers: i.tickers })), sources: n.sources };
  await rSet("aqta:news:latest:v1", JSON.stringify(summary));
  return Response.json(summary);
}
