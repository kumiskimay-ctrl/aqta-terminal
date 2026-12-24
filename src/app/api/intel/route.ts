import { failure } from "@/server/cache";
import { loadIntel } from "@/server/intel";
import type { IntelOut } from "@/lib/intel";

/** Intelijen lintas pasar: rezim, konfluensi, divergensi, korelasi, kualitas data. Cache 5 menit. */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export type IntelData = IntelOut & { stale: boolean; cachedAt: number };

export async function GET() {
  try {
    const { value, at, stale } = await loadIntel();
    return Response.json({ ...value, stale, cachedAt: at } satisfies IntelData);
  } catch (error) {
    return failure(error);
  }
}
