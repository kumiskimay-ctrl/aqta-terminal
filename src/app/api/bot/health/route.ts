import { readFile } from "node:fs/promises";
import path from "node:path";
import { OFFLINE_AFTER } from "@/server/bot/ops";

/** Detak bot, publik: tanpa saldo, posisi, atau sinyal. 503 = pernah jalan tetapi sekarang berhenti melapor. */
export const dynamic = "force-dynamic";
const dir = () => process.env.BOT_VIEW_DIR || "/botdata";

export async function GET() {
  let at: number | null = null;
  try { at = Number(JSON.parse(await readFile(path.join(/*turbopackIgnore: true*/ dir(), "status.json"), "utf8")).at) || null; } catch { /* belum pernah jalan */ }
  const age = at === null ? null : Math.round((Date.now() - at) / 1000);
  const online = age !== null && age * 1000 <= OFFLINE_AFTER;
  return Response.json({ deployed: at !== null, online, heartbeatAgeSeconds: age }, { status: at !== null && !online ? 503 : 200, headers: { "cache-control": "no-store" } });
}
