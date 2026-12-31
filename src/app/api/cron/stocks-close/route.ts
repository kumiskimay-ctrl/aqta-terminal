import type { NextRequest } from "next/server";
import { aiEnabled } from "@/server/ai/config";
import { runAnalysis } from "@/server/ai/engine";
import { buildBrief } from "@/server/ai/packets";
import { cronAuthorized } from "@/server/cronAuth";
import { loadIdx } from "@/server/idxData";
import { saveClose } from "@/server/idxHistory";
import { rGet, rSet } from "@/server/redis";

/**
 * Dipanggil penjadwal sekitar 18.27 WIB pada hari kerja (dan dua percobaan ulang). Aman dipanggil berulang:
 * snapshot disimpan sekali per hari bursa, dan dilewati bila data belum berubah dari penutupan sebelumnya (libur/belum diperbarui).
 * Market Brief dibuat paling banyak sekali per hari bursa; percobaan ulang hanya memanggil LLM bila sebelumnya gagal.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  if (!cronAuthorized(req)) return Response.json({ error: "Tidak diizinkan." }, { status: 401 });
  try {
    const { value, at } = await loadIdx({ fresh: true });
    const saved = await saveClose(value, Date.now(), { ignoreHours: process.env.CRON_IGNORE_HOURS === "1" });
    let brief: string = "dilewati";
    const latest = saved.status === "saved" ? await rGet("aqta:ai:brief:latest:v1") : null;
    if (saved.status === "saved" && latest && (() => { const l = JSON.parse(latest) as { date?: string; lazy?: boolean }; return l.date === saved.date && !l.lazy; })()) brief = "sudah ada";
    else if (saved.status === "saved" && aiEnabled()) {
      const built = await buildBrief();
      if (built.ok) {
        const res = await runAnalysis({ feature: "brief", user: "system", packet: built.packet, task: built.task, ttlSec: built.ttlSec });
        if (res.ok) {
          await rSet("aqta:ai:brief:latest:v1", JSON.stringify({ ...res, date: saved.date }));
          brief = res.meta.cached ? "sudah ada (cache)" : "dibuat";
        } else brief = `gagal: ${res.code}`;
      } else brief = `gagal: ${built.message}`;
    } else if (saved.status === "saved") brief = "AI nonaktif";
    return Response.json({ dataAt: at, snapshot: saved, brief });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[stocks-close cron] gagal:", message);
    return Response.json({ status: "error", error: message }, { status: 502 });
  }
}
