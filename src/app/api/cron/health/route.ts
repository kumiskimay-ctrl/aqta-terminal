import { peek, put } from "@/server/cache";
import { cronAuthorized } from "@/server/cronAuth";
import { loadMarkets, MARKETS_KEY } from "@/server/markets";
import { quotaProblem } from "@/lib/quota";
import { redisCommandsToday, redisKind, rGet, rSetEx } from "@/server/redis";
import type { MarketRow } from "@/lib/types";

/**
 * Pemeriksaan kesehatan untuk penjadwal: gagal (HTTP 503) bila Redis tidak terjangkau atau daftar pasar tidak disegarkan > 20 menit.
 * GitHub Actions mengirim email kegagalan ke pemilik repo, jadi masalah diketahui sebelum pengguna merasakannya.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  if (!cronAuthorized(req)) return Response.json({ error: "tidak berwenang" }, { status: 401 });
  const problems: string[] = [];
  const kind = redisKind();
  if (kind !== "upstash") problems.push("Redis Upstash belum dikonfigurasi (memakai memori proses, tidak dibagi antar server).");
  try {
    await rSetEx("aqta:health:ping", String(Date.now()), 60);
    if (!(await rGet("aqta:health:ping"))) problems.push("Redis tidak mengembalikan data yang baru ditulis.");
  } catch (e) { problems.push(`Redis gagal: ${e instanceof Error ? e.message : "tidak diketahui"}`); }
  let m = await peek<MarketRow[]>(MARKETS_KEY).catch(() => null);
  // Jadwal GitHub sering telat puluhan menit. Bila salinan basi, segarkan sendiri sebelum menilai.
  if (!m || Date.now() - m.at > 15 * 60_000) {
    try {
      const rows = await loadMarkets();
      if (rows.length >= 50) { await put(MARKETS_KEY, rows); m = await peek<MarketRow[]>(MARKETS_KEY).catch(() => null); }
    } catch { /* dinilai dari salinan yang ada */ }
  }
  const age = m ? Math.round((Date.now() - m.at) / 60_000) : null;
  if (age == null) problems.push("Belum ada salinan daftar pasar.");
  else if (age > 20) problems.push(`Daftar pasar terakhir disegarkan ${age} menit lalu (batas 20).`);
  const cmds = await redisCommandsToday().catch(() => null);
  const qp = quotaProblem(cmds, process.env.UPSTASH_DAILY_COMMAND_LIMIT);
  if (qp) problems.push(qp);
  return Response.json({ ok: problems.length === 0, problems, redis: kind, redisCommandsToday: cmds, quotaLimitSet: !!process.env.UPSTASH_DAILY_COMMAND_LIMIT, marketsAgeMin: age }, { status: problems.length ? 503 : 200 });
}
