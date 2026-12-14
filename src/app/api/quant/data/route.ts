import { failure } from "@/server/cache";
import { availability } from "@/server/quant/market";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

/** Matriks ketersediaan data (real-time / delayed / terbatas / tidak tersedia) + cek koneksi sumber. */
export async function GET() {
  try {
    return Response.json(await availability());
  } catch (e) {
    return failure(e);
  }
}
