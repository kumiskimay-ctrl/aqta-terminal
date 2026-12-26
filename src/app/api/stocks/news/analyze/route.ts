import { sessionUser } from "@/server/auth";
import { NextResponse } from "next/server";
import { IDX_STOCKS } from "@/data/idx";
import { mentionedStocks } from "@/lib/stocks/newsInsight";
import { runAnalysis } from "@/server/ai/engine";
import { stockNews } from "@/server/stockNews";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const TASK = `Analisis mendalam satu berita pasar modal Indonesia untuk investor. Yang tersedia hanya judul dan ringkasan RSS, bukan isi artikel.
- ringkasan: 2-3 kalimat tentang arti berita ini bagi pasar.
- interpretasi: 2-4 butir tentang jalur dampaknya (sektor, biaya, permintaan, likuiditas, sentimen), masing-masing dengan alasan.
- prediksi: 1-3 skenario beserta syarat yang membatalkannya.
- risiko: hal yang perlu dipantau investor.
Tambahkan dua bidang di objek JSON yang sama:
"sentimen": "positif"|"netral"|"negatif" (dampak bagi pasar saham Indonesia),
"saham_terkait": [{"kode": kode BEI 4 huruf, "alasan": string}], paling banyak 5, hanya bila kaitannya jelas; boleh kosong.`;

const fail = (message: string, status: number) => NextResponse.json({ ok: false, code: "llm", message }, { status });

export async function POST(req: Request) {
  const user = await sessionUser(req);
  if (!user) return fail("Sesi habis. Silakan login lagi.", 401);
  const body = (await req.json().catch(() => null)) as { link?: unknown } | null;
  const names = new Map(IDX_STOCKS);
  const news = await stockNews(new Set(names.keys()));
  // Berita diambil dari daftar server, bukan dari teks kiriman klien.
  const item = news.items.find((i) => i.link === body?.link);
  if (!item) return fail("Berita ini sudah tidak ada di daftar. Muat ulang halaman.", 404);

  const mentioned = mentionedStocks(item.title, item.tickers, IDX_STOCKS).map((kode) => ({ kode, nama: names.get(kode) }));
  const result = await runAnalysis({
    feature: "news",
    user: decodeURIComponent(user),
    task: TASK,
    ttlSec: 86_400,
    packet: {
      version: item.link,
      asOf: new Date(item.at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }),
      sources: [{ id: "berita", nama: item.source, url: item.link }],
      facts: { judul: item.title, ringkasan_rss: item.summary ?? "", topik: item.topics, emiten_disebut: mentioned },
      gaps: ["Isi lengkap artikel tidak dibaca; analisis hanya dari judul dan ringkasan RSS."],
    },
  });
  if (result.ok && result.analysis.saham_terkait) result.analysis.saham_terkait = result.analysis.saham_terkait.filter((s) => names.has(s.kode));
  return NextResponse.json(result);
}
