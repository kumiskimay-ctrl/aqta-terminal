import { NextResponse, after } from "next/server";
import { IDX_STOCKS } from "@/data/idx";
import { ensureAnalyses, getAnalyses } from "@/server/ai/newsBatch";
import { stockNews } from "@/server/stockNews";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Berita (RSS + keterbukaan IDX) beserta analisis AI otomatis yang sudah tersimpan. Item yang belum dianalisis diproses di latar belakang. */
export async function GET() {
  const news = await stockNews(new Set(IDX_STOCKS.map(([c]) => c)));
  if (!news.items.length) return NextResponse.json(news);
  const { ai, status } = await getAnalyses(news.items);
  if (status.enabled && status.pending > 0) after(() => ensureAnalyses(news.items).then(() => undefined, () => undefined));
  return NextResponse.json({ ...news, ai, aiStatus: status });
}
