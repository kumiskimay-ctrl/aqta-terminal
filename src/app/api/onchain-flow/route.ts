import { readSnapshot, StoreError } from "@/server/flowSnapshot";

/** Hanya membaca snapshot bersama yang disimpan cron. Tidak pernah memanggil Blockscout. */
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snap = await readSnapshot();
    if (!snap) return Response.json({ error: "Snapshot pertama belum dibuat. Jalankan workflow GitHub Actions \"onchain-cron\" (Run workflow), lalu muat ulang." }, { status: 503 });
    return Response.json(snap, { headers: { "cache-control": "private, max-age=30" } });
  } catch (error) {
    const message = error instanceof StoreError ? error.message : "Penyimpanan snapshot tidak dapat dihubungi.";
    return Response.json({ error: message }, { status: 502 });
  }
}
