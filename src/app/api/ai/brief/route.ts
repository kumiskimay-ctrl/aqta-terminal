import { NextResponse } from "next/server";
import { aiEnabled, wibDate } from "@/server/ai/config";
import { runAnalysis } from "@/server/ai/engine";
import { buildBrief } from "@/server/ai/packets";
import { minutesWib } from "@/server/idxHistory";
import { rGet, rIncrWindow, rSet } from "@/server/redis";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const KEY = "aqta:ai:brief:latest:v1";
const CLOSE_MIN = 16 * 60 + 30;
type Stored = { date?: string; lazy?: boolean; ok?: boolean; meta?: { generatedAt?: number } };
let building: Promise<void> | null = null;

/** Brief sementara (dibuat saat dibuka) dianggap basi bila dibuat sebelum penutupan dan kini sudah lewat penutupan. */
function fresh(cur: Stored | null, now: number): boolean {
  if (!cur || cur.ok === false || cur.date !== wibDate(now)) return false;
  if (!cur.lazy) return true;
  const day = new Date(now + 7 * 3600_000).getUTCDay();
  const was = cur.meta?.generatedAt ?? 0;
  return !(day >= 1 && day <= 5 && minutesWib(now) >= CLOSE_MIN && minutesWib(was) < CLOSE_MIN);
}

async function build(now: number): Promise<void> {
  const built = await buildBrief();
  if (!built.ok) return;
  const res = await runAnalysis({ feature: "brief", user: "system", packet: built.packet, task: built.task, ttlSec: built.ttlSec });
  if (res.ok) await rSet(KEY, JSON.stringify({ ...res, date: wibDate(now), lazy: true }));
}

/**
 * Market Brief terbaru, sama untuk semua pengguna. Biasanya sudah dibuat penjadwal setelah penutupan; bila belum ada untuk hari ini,
 * server menyusunnya sendiri saat pertama dibuka (satu kali, hasilnya dipakai bersama) sehingga pengguna tidak perlu melakukan apa pun.
 */
export async function GET() {
  const now = Date.now();
  const read = async () => {
    const raw = await rGet(KEY).catch(() => null);
    return raw ? (JSON.parse(raw) as Stored) : null;
  };
  let cur = await read();
  if (cur && fresh(cur, now)) return NextResponse.json(cur);
  if (!aiEnabled()) return cur?.ok ? NextResponse.json(cur) : NextResponse.json({ ok: false, code: "disabled", message: "AI belum aktif, jadi Market Brief belum bisa disusun." });
  // Satu penyusun saja; yang lain diminta menunggu sebentar.
  if (!building && (await rIncrWindow("aqta:ai:brief:lock", 50).catch(() => 1)) === 1) {
    building = build(now).catch((e) => console.error("[brief] gagal:", e instanceof Error ? e.message : e)).finally(() => { building = null; });
  }
  if (building) await Promise.race([building, new Promise((r) => setTimeout(r, 50_000))]);
  cur = await read();
  if (cur?.ok) return NextResponse.json(cur);
  return NextResponse.json({ ok: false, code: "busy", pending: true, message: "Market Brief sedang disusun. Halaman akan memuatnya sendiri." });
}
