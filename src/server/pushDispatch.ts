import { NextRequest } from "next/server";
import { ensureWhaleWatcher, whaleSnapshot } from "@/server/whales";
import { loadIdx } from "@/server/idxData";
import { GET as pricesGET } from "@/app/api/analyst/prices/route";
import { GET as buzzGET } from "@/app/api/buzz/route";
import type { BuzzData } from "@/app/api/buzz/route";
import { BUZZ_GAP, DAILY_MAX, HOLD, WHALE_GAP, buzzImportant, todayCount, whaleThreshold, type DayCount } from "@/server/pushPolicy";
import { removeSub, saveSub, sendPush, type PushSub } from "@/server/push";

const GAP = 15 * 60_000;
const usd = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${Math.round(n / 1e3)}K`);

/** Evaluasi dan kirim notifikasi untuk daftar langganan. Dipakai penjadwal (semua perangkat) dan tick dari halaman terbuka (satu perangkat). */
export async function dispatchPush(subs: [string, PushSub][]): Promise<number> {
  const needWhale = subs.some(([, s]) => s.prefs.whale.on || s.prefs.positions.on);
  const needBuzz = subs.some(([, s]) => s.prefs.buzz.on);
  const needPrice = subs.some(([, s]) => s.alerts.length);
  const now = Date.now();

  let events: ReturnType<typeof whaleSnapshot>["events"] = [];
  if (needWhale) { try { await ensureWhaleWatcher(); events = whaleSnapshot().events; } catch { /* lewati putaran ini */ } }
  let buzz: BuzzData["items"] = [];
  if (needBuzz) { try { buzz = ((await (await buzzGET()).json()) as BuzzData).items ?? []; } catch { /* lewati */ } }
  let prices: Record<string, number | null> = {};
  const stockPx: Record<string, number | null> = {};
  if (needPrice) {
    try {
      const coins = [...new Set(subs.flatMap(([, s]) => s.alerts.filter((a) => a.kind !== "saham").map((a) => a.coin)))].slice(0, 50).join(",");
      if (coins) prices = ((await (await pricesGET(new NextRequest(`https://x.local/api/analyst/prices?coins=${coins}`))).json()) as { prices: Record<string, number | null> }).prices ?? {};
    } catch { /* lewati */ }
    try {
      const want = new Set(subs.flatMap(([, s]) => s.alerts.filter((a) => a.kind === "saham").map((a) => a.coin)));
      if (want.size) for (const r of (await loadIdx()).value) if (want.has(r.code)) stockPx[r.code] = r.price;
    } catch { /* lewati */ }
  }
  const priceOf = (a: { coin: string; kind?: string }) => (a.kind === "saham" ? stockPx[a.coin] : prices[a.coin]);

  // Ambang "janggal": hanya transaksi/posisi yang masuk 5% terbesar di antara kejadian terbaru (dan di atas lantai nominal).
  const tradeUsd = events.filter((e) => e.kind !== "position").map((e) => e.usd);
  const posUsd = events.filter((e) => e.kind === "position").map((e) => e.usd);

  let sent = 0;
  const work = async ([h, s]: [string, PushSub]) => {
    let dead = false;
    let dirty = false;
    // Kuota harian (WIB): whale + posisi berbagi 5 per hari, berita 5 per hari. Alert harga buatan sendiri tidak dibatasi.
    const day: DayCount = todayCount(s.seen.day, now);
    const quota = (bucket: "whale" | "buzz") => day[bucket] < DAILY_MAX;
    // Whale dan posisi berbagi satu jeda (gapKind "whale") sehingga total maksimal 1 notifikasi per jam.
    // Kejadian pertama ditahan HOLD menit supaya yang terbesar di jendela itu yang dikirim.
    const hold = (kind: string) => {
      const k = `${kind}Hold`;
      if (!s.seen.last[k]) { s.seen.last[k] = now; dirty = true; return true; }
      return now - s.seen.last[k] < HOLD;
    };
    const push = async (kind: string, title: string, body: string, url: string, gap = GAP, bucket?: "whale" | "buzz", gapKind = kind) => {
      if (dead || now - (s.seen.last[gapKind] ?? 0) < gap) return false;
      if (bucket && !quota(bucket)) return false;
      if (bucket && hold(kind)) return false;
      const ok = await sendPush(s, { title, body, url, tag: `aqta-${kind}` });
      if (!ok) { dead = true; return false; }
      s.seen.last[`${kind}Hold`] = 0;
      s.seen.last[gapKind] = now; if (bucket) day[bucket]++; s.seen.day = day; dirty = true; sent++; return true;
    };

    // Alert harga: kirim segera (jeda pendek), lalu hapus alert yang sudah tercapai.
    const fired = s.alerts.filter((a) => { const p = priceOf(a); return p != null && (a.dir === "above" ? p >= a.price : p <= a.price); });
    if (fired.length) {
      const a = fired[0];
      const body = fired.length > 1 ? `${fired.length} alert tercapai: ${fired.map((x) => x.coin).join(", ")}` : `${a.coin} ${a.dir === "above" ? "naik ke ≥" : "turun ke ≤"} ${a.price} (harga ${priceOf(a)})`;
      if (await push("price", "Alert harga tercapai", body, fired.every((x) => x.kind === "saham") ? "/stocks?tab=meja" : "/tools?tab=alerts", 30_000)) { s.alerts = s.alerts.filter((x) => !fired.includes(x)); dirty = true; }
    }

    if (s.prefs.whale.on) {
      const min = whaleThreshold(tradeUsd, s.prefs.whale.minUsd);
      const ev = events.filter((e) => e.t > s.seen.whaleT && e.kind !== "position" && e.usd >= min);
      if (ev.length && !quota("whale")) { s.seen.whaleT = Math.max(...ev.map((e) => e.t)); dirty = true; }
      else if (ev.length) {
        const top = ev.reduce((a, b) => (b.usd > a.usd ? b : a));
        if (await push("whale", ev.length > 1 ? `${ev.length} transaksi whale besar` : "Transaksi whale besar", `${top.coin} ${usd(top.usd)}: ${top.title.slice(0, 70)}`, "/alerts?tab=feed", WHALE_GAP, "whale")) s.seen.whaleT = Math.max(...ev.map((e) => e.t));
      }
    }
    if (s.prefs.positions.on) {
      const min = whaleThreshold(posUsd, s.prefs.positions.minUsd);
      const ev = events.filter((e) => e.t > s.seen.posT && e.kind === "position" && e.usd >= min);
      if (ev.length && !quota("whale")) { s.seen.posT = Math.max(...ev.map((e) => e.t)); dirty = true; }
      else if (ev.length) {
        const top = ev.reduce((a, b) => (b.usd > a.usd ? b : a));
        if (await push("pos", ev.length > 1 ? `${ev.length} perubahan posisi whale besar` : "Perubahan posisi whale besar", `${top.title.slice(0, 90)} (${usd(top.usd)})`, "/alerts?tab=positions", WHALE_GAP, "whale", "whale")) s.seen.posT = Math.max(...ev.map((e) => e.t));
      }
    }
    if (s.prefs.buzz.on) {
      const fresh = buzz.filter((b) => b.at > s.seen.buzzAt && buzzImportant(b));
      if (fresh.length && !quota("buzz")) { s.seen.buzzAt = Math.max(...fresh.map((b) => b.at)); dirty = true; }
      else if (fresh.length) {
        const f = fresh[0];
        if (await push("buzz", fresh.length > 1 ? `${fresh.length} kabar penting` : "Kabar penting", f.title.slice(0, 120), "/alerts?tab=buzz", BUZZ_GAP, "buzz")) s.seen.buzzAt = Math.max(...fresh.map((b) => b.at));
      }
    }
    // Tulis ke Redis hanya bila ada yang berubah (mengirim, alert tercapai) supaya 1000+ pelanggan tidak membanjiri kuota gratis.
    if (dead) await removeSub(s.sub.endpoint);
    else if (dirty) await saveSub(h, s as PushSub);
  };
  // Kirim paralel (20 sekaligus) dengan batas waktu agar muat di fungsi serverless gratis; sisanya diproses di putaran berikutnya.
  const deadline = Date.now() + 45_000;
  let next = 0;
  const lanes = Array.from({ length: Math.min(20, subs.length) }, async () => {
    while (next < subs.length && Date.now() < deadline) { const i = next++; try { await work(subs[i]); } catch { /* lewati satu pelanggan */ } }
  });
  await Promise.all(lanes);
  return sent;
}
