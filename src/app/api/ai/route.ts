import { NextResponse } from "next/server";
import type { AiResponse } from "@/lib/ai/types";
import { aiConfig, aiEnabled } from "@/server/ai/config";
import { runAnalysis, type AiFeature } from "@/server/ai/engine";
import { buildChat, buildCrypto, buildCorpAction, buildDisclosure, buildForensics, buildNews, buildOpportunity, buildSector, buildStock, buildVolume, type Built } from "@/server/ai/packets";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const who = (req: Request) => {
  const raw = req.headers.get("x-aqta-user");
  return raw ? decodeURIComponent(raw) : null;
};

export async function GET() {
  const c = aiConfig();
  return NextResponse.json({ enabled: aiEnabled(), model: aiEnabled() ? c.model : null, userDailyLimit: c.userDaily });
}

/** Satu pintu untuk semua fitur AI. Paket data dibuat di server dari data sistem; klien hanya mengirim pilihan dan teks miliknya sendiri. */
export async function POST(req: Request) {
  const user = who(req);
  if (!user) return NextResponse.json({ error: "Sesi habis." }, { status: 401 });
  const raw = await req.text();
  if (raw.length > 30_000) return NextResponse.json({ ok: false, code: "input", message: "Permintaan terlalu besar." } satisfies AiResponse, { status: 413 });
  let b: Record<string, unknown>;
  try {
    b = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, code: "input", message: "Isi permintaan tidak valid." } satisfies AiResponse, { status: 400 });
  }
  const kind = String(b.kind ?? "") as AiFeature;
  let built: Built;
  switch (kind) {
    case "stock": built = await buildStock(String(b.kode ?? "")); break;
    case "news": built = await buildNews(); break;
    case "disclosure": built = buildDisclosure(String(b.teks ?? "")); break;
    case "forensics": built = buildForensics({ t: (b.t ?? {}) as Record<string, unknown>, p: (b.p ?? {}) as Record<string, unknown>, mcap: b.mcap }); break;
    case "volume": built = await buildVolume(); break;
    case "sector": built = await buildSector(); break;
    case "opportunity": built = await buildOpportunity(); break;
    case "corpaction": built = await buildCorpAction({ jenis: b.jenis, kode: b.kode, teks: b.teks, nilai: b.nilai }); break;
    case "crypto": built = await buildCrypto(String(b.coin ?? "")); break;
    case "chat": built = await buildChat(String(b.pertanyaan ?? "")); break;
    default: return NextResponse.json({ ok: false, code: "input", message: "Jenis analisis tidak dikenal." } satisfies AiResponse, { status: 400 });
  }
  if (!built.ok) return NextResponse.json({ ok: false, code: built.code, message: built.message } satisfies AiResponse, { status: built.code === "input" ? 400 : 200 });
  const res = await runAnalysis({ feature: kind, user, packet: built.packet, task: built.task, ttlSec: built.ttlSec });
  // Fakta deterministik tetap dikembalikan saat AI nonaktif/terbatas, agar pengguna tidak kehilangan data.
  return NextResponse.json(res.ok ? res : { ...res, facts: built.packet.facts, sources: built.packet.sources });
}
