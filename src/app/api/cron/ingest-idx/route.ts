import type { NextRequest } from "next/server";
import { cronAuthorized } from "@/server/cronAuth";
import { sanitize, saveIdxIngest } from "@/server/idxIngest";

export const dynamic = "force-dynamic";

/** Penerima data dari kolektor di komputer pemilik. Dijaga CRON_SECRET. */
export async function POST(req: NextRequest) {
  if (!cronAuthorized(req)) return Response.json({ error: "Tidak diizinkan." }, { status: 401 });
  const text = await req.text();
  if (text.length > 2_000_000) return Response.json({ error: "Data terlalu besar." }, { status: 413 });
  let body: unknown;
  try { body = JSON.parse(text); } catch { return Response.json({ error: "JSON tidak valid." }, { status: 400 }); }
  const d = sanitize(body);
  if (!d) return Response.json({ error: "Data tidak berisi baris yang valid." }, { status: 422 });
  await saveIdxIngest(d);
  return Response.json({ ok: true, date: d.date, brokers: d.brokers.length, foreign: d.foreign.length });
}
