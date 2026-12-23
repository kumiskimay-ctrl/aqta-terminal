import { timingSafeEqual } from "node:crypto";
import { NextRequest } from "next/server";
import { ensureWhaleWatcher, whaleSnapshot } from "@/server/whales";
import { GET as pricesGET } from "@/app/api/analyst/prices/route";
import { GET as buzzGET } from "@/app/api/buzz/route";
import type { BuzzData } from "@/app/api/buzz/route";
import { loadSubs, removeSub, saveSub, sendPush, vapidReady, type PushSub } from "@/server/push";

/** Dipanggil penjadwal (GitHub Actions tiap 5 menit). Mengirim ringkasan santai: satu notifikasi per kategori, jeda minimal 15 menit. */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const GAP = 15 * 60_000;
const usd = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${Math.round(n / 1e3)}K`);

function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return given.length === want.length && timingSafeEqual(given, want);
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) return Response.json({ error: "Tidak diizinkan." }, { status: 401 });
  if (!vapidReady()) return Response.json({ ok: false, reason: "VAPID belum diatur" });
  const subs = await loadSubs();
  if (!subs.length) return Response.json({ ok: true, subs: 0 });

  const needWhale = subs.some(([, s]) => s.prefs.whale.on || s.prefs.positions.on);
  const needBuzz = subs.some(([, s]) => s.prefs.buzz.on);
  const needPrice = subs.some(([, s]) => s.alerts.length);
  const now = Date.now();

  let events: ReturnType<typeof whaleSnapshot>["events"] = [];
  if (needWhale) { try { await ensureWhaleWatcher(); events = whaleSnapshot().events; } catch { /* lewati putaran ini */ } }
  let buzz: BuzzData["items"] = [];
  if (needBuzz) { try { buzz = ((await (await buzzGET()).json()) as BuzzData).items ?? []; } catch { /* lewati */ } }
  let prices: Record<string, number | null> = {};
  if (needPrice) {
    try {
      const coins = [...new Set(subs.flatMap(([, s]) => s.alerts.map((a) => a.coin)))].slice(0, 50).join(",");
      prices = ((await (await pricesGET(new NextRequest(`https://x.local/api/analyst/prices?coins=${coins}`))).json()) as { prices: Record<string, number | null> }).prices ?? {};
    } catch { /* lewati */ }
  }

  let sent = 0;
  for (const [h, s] of subs) {
    let dead = false;
    let dirty = false;
    const push = async (kind: string, title: string, body: string, url: string, gap = GAP) => {
      if (dead || now - (s.seen.last[kind] ?? 0) < gap) return false;
      const ok = await sendPush(s, { title, body, url, tag: `aqta-${kind}` });
      if (!ok) { dead = true; return false; }
      s.seen.last[kind] = now; dirty = true; sent++; return true;
    };

    // Alert harga: kirim segera (jeda pendek), lalu hapus alert yang sudah tercapai.
    const fired = s.alerts.filter((a) => { const p = prices[a.coin]; return p != null && (a.dir === "above" ? p >= a.price : p <= a.price); });
    if (fired.length) {
      const a = fired[0];
      const body = fired.length > 1 ? `${fired.length} alert tercapai: ${fired.map((x) => x.coin).join(", ")}` : `${a.coin} ${a.dir === "above" ? "naik ke ≥" : "turun ke ≤"} ${a.price} (harga ${prices[a.coin]})`;
      if (await push("price", "Alert harga tercapai", body, "/tools?tab=alerts", 30_000)) { s.alerts = s.alerts.filter((x) => !fired.includes(x)); dirty = true; }
    }

    if (s.prefs.whale.on) {
      const ev = events.filter((e) => e.t > s.seen.whaleT && e.kind !== "position" && e.usd >= s.prefs.whale.minUsd);
      if (ev.length) {
        const top = ev.reduce((a, b) => (b.usd > a.usd ? b : a));
        if (await push("whale", `${ev.length} transaksi whale baru`, `Terbesar: ${top.coin} ${usd(top.usd)} (${top.title.slice(0, 60)})`, "/alerts?tab=feed")) s.seen.whaleT = Math.max(...ev.map((e) => e.t));
      } else if (events.length) s.seen.whaleT = Math.max(s.seen.whaleT, ...events.filter((e) => e.kind !== "position").map((e) => e.t));
    }
    if (s.prefs.positions.on) {
      const ev = events.filter((e) => e.t > s.seen.posT && e.kind === "position" && e.usd >= s.prefs.positions.minUsd);
      if (ev.length) {
        const top = ev.reduce((a, b) => (b.usd > a.usd ? b : a));
        if (await push("pos", `${ev.length} perubahan posisi whale`, `${top.title.slice(0, 90)} (${usd(top.usd)})`, "/alerts?tab=positions")) s.seen.posT = Math.max(...ev.map((e) => e.t));
      } else if (events.length) s.seen.posT = Math.max(s.seen.posT, ...events.filter((e) => e.kind === "position").map((e) => e.t));
    }
    if (s.prefs.buzz.on) {
      const fresh = buzz.filter((b) => b.at > s.seen.buzzAt && (b.people.length > 0 || b.tags.includes("Listing") || b.tags.includes("Hack")));
      if (fresh.length) {
        const f = fresh[0];
        if (await push("buzz", `${fresh.length} kabar influencer baru`, f.title.slice(0, 120), "/alerts?tab=buzz")) s.seen.buzzAt = Math.max(...fresh.map((b) => b.at));
      } else if (buzz.length) s.seen.buzzAt = Math.max(s.seen.buzzAt, ...buzz.map((b) => b.at));
    }
    if (dead) await removeSub(s.sub.endpoint);
    else await saveSub(h, s as PushSub);
  }
  return Response.json({ ok: true, subs: subs.length, sent });
}
