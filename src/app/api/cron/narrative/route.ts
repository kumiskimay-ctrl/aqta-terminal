import type { NextRequest } from "next/server";
import { wibDate } from "@/server/ai/config";
import { KNOWN } from "@/server/ai/packets";
import { cronAuthorized } from "@/server/cronAuth";
import { loadIdx } from "@/server/idxData";
import { accumulateHits, processTicker, readResult, universe } from "@/server/narrativeDaily";
import { stockNews } from "@/server/stockNews";

/**
 * Narrative vs Reality otomatis, 1x per hari (lihat .github/workflows/stocks-cron.yml). Tanpa LLM: biaya token nol.
 * Satu panggilan memproses sebanyak mungkin emiten dalam ±45 detik dan melaporkan `remaining`; penjadwal memanggil ulang
 * sampai `remaining` = 0. Emiten yang sudah selesai hari ini dilewati, jadi aman dipanggil berulang.
 * Semesta emiten: NARRATIVE_WATCH (env, koma) + emiten yang pernah dibuka pengguna + emiten yang muncul di berita bertema.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  if (!cronAuthorized(req)) return Response.json({ error: "Tidak diizinkan." }, { status: 401 });
  const deadline = Date.now() + 45_000;
  const today = wibDate();
  const max = Math.max(1, Math.min(200, Number(process.env.NARRATIVE_MAX_TICKERS) || 100));
  try {
    const news = await stockNews(KNOWN);
    const hits = await accumulateHits(news.items);
    const rows = await loadIdx().then((r) => r.value).catch(() => []);
    const codes = await universe(hits, max, rows);
    let processed = 0, skipped = 0, parsed = 0;
    const errors: string[] = [];
    const left: string[] = [];
    for (const code of codes) {
      const prev = await readResult(code);
      if (prev && prev.date === today && prev.complete) {
        skipped++;
        continue;
      }
      if (Date.now() > deadline - 8_000) {
        left.push(code);
        continue;
      }
      const r = await processTicker(code, { deadline, hits, rows });
      processed++;
      parsed += r.parsed;
      if (r.partial) left.push(code);
      errors.push(...r.errors.map((e) => `${code}: ${e}`));
    }
    return Response.json({ date: today, universe: codes.length, processed, skipped, newDocsParsed: parsed, remaining: left.length, errors: errors.slice(0, 12), ai: "tidak dipakai (0 token)" });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[narrative cron] gagal:", message);
    return Response.json({ status: "error", error: message }, { status: 502 });
  }
}
