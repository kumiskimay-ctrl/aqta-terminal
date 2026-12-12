import { brief } from "@/server/brief";
import { failure } from "@/server/cache";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Ringkasan AI gabungan: pasar, peluang, whale, berita, risiko. */
export async function GET() {
  try {
    return Response.json(await brief());
  } catch (e) {
    return failure(e);
  }
}
