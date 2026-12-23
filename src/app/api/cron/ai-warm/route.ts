import { cronAuthorized } from "@/server/cronAuth";
import { aiEnabled } from "@/server/ai/config";
import { runAnalysis } from "@/server/ai/engine";
import { buildNews, buildOpportunity, buildSector, buildStock, buildVolume, type Built } from "@/server/ai/packets";
import { loadIdx } from "@/server/idxData";

/**
 * Pemanasan AI: menyusun analisis yang paling sering dibuka (pasar, sektor, peluang, berita, saham teraktif) satu kali,
 * hasilnya dipakai bersama semua pengguna. Hanya memakai separuh jatah harian AI gratis; sisanya untuk permintaan pengguna.
 * Aman dipanggil berulang: hasil yang sudah ada di cache tidak memanggil AI lagi.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const GAP_MS = 4_000; // jeda antar panggilan agar tidak melewati batas per menit tingkat gratis

export async function GET(req: Request) {
  if (!cronAuthorized(req)) return Response.json({ error: "tidak berwenang" }, { status: 401 });
  if (!aiEnabled()) return Response.json({ ok: false, message: "AI belum aktif." });
  const started = Date.now();
  const jobs: [string, () => Promise<Built>][] = [
    ["volume", buildVolume], ["sektor", buildSector], ["peluang", buildOpportunity], ["berita", buildNews],
  ];
  try {
    const { value } = await loadIdx();
    const top = [...value].filter((r) => r.value != null).sort((a, b) => (b.value ?? 0) - (a.value ?? 0)).slice(0, 12);
    for (const r of top) jobs.push([r.code, () => buildStock(r.code)]);
  } catch { /* data IDX belum ada: lewati saham */ }

  const done: string[] = [];
  const skipped: string[] = [];
  for (const [name, build] of jobs) {
    if (Date.now() - started > 45_000) { skipped.push(name); continue; }
    try {
      const b = await build();
      if (!b.ok) { skipped.push(name); continue; }
      const res = await runAnalysis({ feature: b.packet.feature as never, user: "system", packet: b.packet, task: b.task, ttlSec: b.ttlSec, prewarm: true });
      if (res.ok) { done.push(`${name}${res.meta.cached ? "(sudah ada)" : ""}`); if (!res.meta.cached) await new Promise((r) => setTimeout(r, GAP_MS)); }
      else { skipped.push(name); if (res.code === "budget") break; }
    } catch { skipped.push(name); }
  }
  return Response.json({ ok: true, selesai: done, dilewati: skipped });
}
