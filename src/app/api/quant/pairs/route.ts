import { failure } from "@/server/cache";
import { pairScan } from "@/server/quant/market";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Pemindai pasangan terkointegrasi dengan validasi di luar sampel. */
export async function GET() {
  try {
    return Response.json(await pairScan());
  } catch (e) {
    return failure(e);
  }
}
