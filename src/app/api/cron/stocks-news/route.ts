import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import { cronAuthorized } from "@/server/cronAuth";
import { KNOWN } from "@/server/ai/packets";
import { rGet, rSet } from "@/server/redis";
import { stockNews } from "@/server/stockNews";

/**
 * Pemeriksaan berita berkala. Menghangatkan cache, menghitung artikel baru, dan menandai yang material.
 * Tidak memanggil LLM (tanpa biaya); versi paket berita berubah otomatis saat ada artikel baru sehingga analisis AI diperbarui saat diminta.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MATERIAL = new Set(["Aksi korporasi", "Dividen", "Laporan keuangan", "Regulasi"]);
const id = (l: string) => createHash("sha256").update(l).digest("hex").slice(0, 12);

export async function GET(req: NextRequest) {
  if (!cronAuthorized(req)) return Response.json({ error: "Tidak diizinkan." }, { status: 401 });
  const n = await stockNews(KNOWN);
  if (!n.items.length) return Response.json({ status: "error", sources: n.sources }, { status: 502 });
  const seen = new Set<string>(JSON.parse((await rGet("aqta:news:seen:v1").catch(() => null)) ?? "[]") as string[]);
  const fresh = n.items.filter((i) => !seen.has(id(i.link)));
  const material = fresh.filter((i) => i.topics.some((t) => MATERIAL.has(t)));
  await rSet("aqta:news:seen:v1", JSON.stringify([...new Set([...n.items.map((i) => id(i.link)), ...seen])].slice(0, 400)));
  const summary = { at: Date.now(), total: n.items.length, newCount: fresh.length, materialCount: material.length, material: material.slice(0, 10).map((i) => ({ title: i.title, source: i.source, topics: i.topics, tickers: i.tickers })), sources: n.sources };
  await rSet("aqta:news:latest:v1", JSON.stringify(summary));
  return Response.json(summary);
}
