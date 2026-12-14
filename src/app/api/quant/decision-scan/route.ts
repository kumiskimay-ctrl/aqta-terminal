import { failure } from "@/server/cache";
import { quantScan } from "@/server/quant/decision";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Keputusan kuantitatif untuk pair teratas menurut volume (dibatasi agar aman dari rate limit). */
export async function GET() {
  try {
    return Response.json(await quantScan(16));
  } catch (e) {
    return failure(e);
  }
}
