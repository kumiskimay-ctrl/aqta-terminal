import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { cronAuthorized } from "@/server/cronAuth";
import { saveFlowDayFromBody } from "@/server/flowDaily";
import { saveBrokerDay } from "@/server/idxBrokerHistory";
import { sanitizeOwners, saveOwners } from "@/server/idxOwners";
import { sanitizeSid } from "@/lib/stocks/sid";
import { saveSid } from "@/server/idxSid";
import { saveOwnership, snapshotFromCsv, snapshotFromPdfPages } from "@/server/ownershipStore";
import { buildEdges, sanitizeGroups, saveGroups } from "@/server/idxGroups";
import { parseBrokerCsv, type BrokerRow, type Trade } from "@/lib/stocks/brokerFlow";
import { saveBrokerStock, saveDone } from "@/server/brokerStock";
import { sanitize, saveIdxIngest } from "@/server/idxIngest";
import { fsNeed, markMissing, saveFs } from "@/server/idxFs";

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
  const bs = (body as { brokerStock?: { csv?: string; rows?: unknown } } | null)?.brokerStock;
  if (bs) {
    let rows: BrokerRow[] = []; let skipped = 0;
    if (typeof bs.csv === "string") { const p = parseBrokerCsv(bs.csv); rows = p.rows; skipped = p.skipped; }
    else if (Array.isArray(bs.rows)) { const csv = "d,s,b,bl,bv,sl,sv\n" + (bs.rows as BrokerRow[]).map((r) => [r.d, r.s, r.b, r.bl, r.bv, r.sl, r.sv].join(",")).join("\n"); const p = parseBrokerCsv(csv); rows = p.rows; skipped = p.skipped; }
    if (!rows.length) return Response.json({ error: "Tidak ada baris broker summary yang valid.", skipped }, { status: 422, headers: h });
    return Response.json({ ok: true, skipped, ...(await saveBrokerStock(rows)) }, { headers: h });
  }
  const dd = (body as { doneDetail?: { stock?: string; date?: string; trades?: Trade[] } } | null)?.doneDetail;
  if (dd) {
    if (!dd.stock || !dd.date || !Array.isArray(dd.trades)) return Response.json({ error: "doneDetail tidak valid." }, { status: 422, headers: h });
    await saveDone(dd.stock.toUpperCase(), dd.date, dd.trades); return Response.json({ ok: true, trades: dd.trades.length }, { headers: h });
  }
  const fsb = body as { fsNeed?: unknown; fsFile?: unknown; fsMissing?: unknown } | null;
  if (fsb?.fsNeed) return Response.json({ ok: true, todo: await fsNeed(Number(fsb.fsNeed) > 1 ? Math.min(120, Number(fsb.fsNeed)) : 60) }, { headers: h });
  if (fsb?.fsFile) { const r = await saveFs(fsb.fsFile); return Response.json(r, { status: r.ok ? 200 : 422, headers: h }); }
  if (Array.isArray(fsb?.fsMissing)) { await markMissing(fsb.fsMissing as { code: string; year: number; per: string }[]); return Response.json({ ok: true }, { headers: h }); }
  const o1 = (body as { ownership?: { csv?: unknown; pdfPages?: unknown; name?: unknown } } | null)?.ownership;
  if (o1) {
    try {
      const nm = typeof o1.name === "string" ? o1.name : "";
      const snap = typeof o1.pdfPages === "string" ? snapshotFromPdfPages(o1.pdfPages, nm) : typeof o1.csv === "string" ? snapshotFromCsv(o1.csv, nm) : null;
      if (!snap) throw new Error("ownership harus berisi pdfPages atau csv.");
      await saveOwnership(snap);
      return Response.json({ ok: true, ownership: snap.rows.length, date: snap.date }, { headers: h });
    } catch (e) { return Response.json({ error: e instanceof Error ? e.message : "gagal" }, { status: 422, headers: h }); }
  }
  const sb = (body as { sid?: unknown } | null)?.sid;
  if (sb) { const s = sanitizeSid(sb); if (!s) return Response.json({ error: "Data SID tidak valid." }, { status: 422, headers: h }); return Response.json({ ok: true, sid: await saveSid(s) }, { headers: h }); }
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
