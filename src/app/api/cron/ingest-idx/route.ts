import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { cronAuthorized } from "@/server/cronAuth";
import { saveFlowDayFromBody } from "@/server/flowDaily";
import { saveBrokerDay } from "@/server/idxBrokerHistory";
import { sanitizeOwners, saveOwners } from "@/server/idxOwners";
import { buildEdges, sanitizeGroups, saveGroups } from "@/server/idxGroups";
import { sanitize, saveIdxIngest } from "@/server/idxIngest";

export const dynamic = "force-dynamic";

/** Penerima data bursa. Diterima dengan CRON_SECRET, atau INGEST_TOKEN (hanya bisa menulis data ini) dari browser di idx.co.id. */
const ORIGIN = "https://www.idx.co.id";
const cors = (req: NextRequest): Record<string, string> => (req.headers.get("origin") === ORIGIN ? { "access-control-allow-origin": ORIGIN, "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "POST, OPTIONS", vary: "origin" } : {});

function tokenOk(req: NextRequest): boolean {
  const t = process.env.INGEST_TOKEN;
  if (!t) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${t}`);
  return given.length === want.length && timingSafeEqual(given, want);
}

export async function OPTIONS(req: NextRequest) {
  return new Response(null, { status: 204, headers: cors(req) });
}

export async function POST(req: NextRequest) {
  const h = cors(req);
  if (!cronAuthorized(req) && !tokenOk(req)) return Response.json({ error: "Tidak diizinkan." }, { status: 401, headers: h });
  const text = await req.text();
  if (text.length > 4_000_000) return Response.json({ error: "Data terlalu besar." }, { status: 413, headers: h });
  let body: unknown;
  try { body = JSON.parse(text); } catch { return Response.json({ error: "JSON tidak valid." }, { status: 400, headers: h }); }
  const ob = (body as { owners?: unknown } | null)?.owners;
  if (ob) { const os = sanitizeOwners(ob); if (!os) return Response.json({ error: "Data pemilik tidak valid." }, { status: 422, headers: h }); await saveOwners(os); return Response.json({ ok: true, owners: os.rows.length, date: os.date }, { headers: h }); }
  const gb = body as { groups?: unknown; groupsDone?: unknown } | null;
  if (gb?.groups) { const gs = sanitizeGroups(gb.groups); await saveGroups(gs); return Response.json({ ok: true, groups: gs.length }, { headers: h }); }
  if (gb?.groupsDone) return Response.json({ ok: true, ...(await buildEdges()) }, { headers: h });
  const fd = (body as { flowDay?: { date?: unknown; data?: unknown } } | null)?.flowDay;
  if (fd) {
    try { return Response.json({ ok: true, flowDay: await saveFlowDayFromBody(String(fd.date), { data: fd.data }) }, { headers: h }); }
    catch (e) { return Response.json({ error: e instanceof Error ? e.message : "gagal" }, { status: 422, headers: h }); }
  }
  const d = sanitize(body);
  if (!d) return Response.json({ error: "Data tidak berisi baris yang valid." }, { status: 422, headers: h });
  const histo = await saveBrokerDay(d);
  await saveIdxIngest(d);
  return Response.json({ ok: true, history: histo, date: d.date, brokers: d.brokers.length, foreign: d.foreign.length }, { headers: h });
}
