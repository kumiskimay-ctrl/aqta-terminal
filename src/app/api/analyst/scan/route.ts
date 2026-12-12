import { failure } from "@/server/cache";
import { scanAll } from "@/server/scanner";

export const dynamic = "force-dynamic";
export const maxDuration = 45;

/** Scanner semua pair lintas bursa + peringkat peluang. */
export async function GET() {
  try {
    return Response.json(await scanAll());
  } catch (e) {
    return failure(e);
  }
}
