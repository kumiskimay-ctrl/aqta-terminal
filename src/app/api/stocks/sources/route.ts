import { brokerDates } from "@/server/idxBrokerHistory";
import { ownerArchiveDates } from "@/server/idxOwners";
import { NextResponse } from "next/server";
import { listFlowDates } from "@/server/flowDaily";
import { loadGlobalMarket } from "@/server/globalMarket";
import { loadIdx } from "@/server/idxData";
import { loadGroupMeta } from "@/server/idxGroups";
import { loadIdxIngest } from "@/server/idxIngest";
import { loadOwners } from "@/server/idxOwners";
import { rGet } from "@/server/redis";
import { readHealth } from "@/server/sourceHealth";
import type { HealthSummary } from "@/lib/sourceHealth";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export type SourceInfo = { health?: HealthSummary; id: string; name: string; origin: string; official: boolean; asOf: string | null; detail: string; ok: boolean; usedBy: string[]; stale?: string };
const iso = (ms: number) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 16).replace("T", " ") + " WIB";

/** Daftar sumber data, asal, kesegarannya, dan fitur yang memakainya. Tidak ada angka karangan: sumber kosong dilaporkan kosong. */
export async function GET() {
  const [bd, od] = await Promise.all([brokerDates(), ownerArchiveDates()]);
  const [idx, flowDates, ingest, owners, grp, global, brief] = await Promise.all([
    loadIdx().catch(() => null), listFlowDates().catch(() => [] as string[]), loadIdxIngest().catch(() => null),
    loadOwners().catch(() => null), loadGroupMeta().catch(() => null), loadGlobalMarket().catch(() => null), rGet("aqta:ai:brief:latest:v1").catch(() => null),
  ]);
  const briefDate = brief ? (JSON.parse(brief) as { date?: string }).date ?? null : null;
  const list: SourceInfo[] = [
    { id: "screener", name: "Harga dan valuasi semua saham", origin: "Screener publik TradingView", official: false, asOf: idx ? iso(idx.at) : null, detail: "Tertunda sekitar 10 menit. Sumber tidak resmi.", ok: !!idx, usedBy: ["Screener", "Sektor", "Opportunity", "Valuasi", "Top Movers", "AI"] },
    { id: "global", name: "IHSG, indeks dunia, kurs, komoditas", origin: "Screener global TradingView", official: false, asOf: global ? iso(global.at) : null, detail: "Dipakai Market Brief dan Tanya AQUANT.", ok: !!global, usedBy: ["Market Brief", "Tanya AQUANT"] },
    { id: "flow", name: "Ringkasan Saham: arus asing per saham", origin: "idx.co.id (resmi), dikirim browser admin", official: true, asOf: flowDates[0] ?? null, detail: `${flowDates.length} hari bursa tersimpan. Satuan lembar saham.`, ok: flowDates.length > 0, usedBy: ["Arus asing", "Detail saham", "AI"] },
    { id: "broker", name: "Total transaksi per broker", origin: "idx.co.id (resmi), dikirim browser admin", official: true, asOf: ingest?.date ?? null, detail: ingest ? `${ingest.brokers.length} broker. Total per anggota bursa, bukan per saham. Arsip harian: ${bd.length} hari${bd.length ? ` (${bd[0]} s/d ${bd[bd.length - 1]})` : ""}.` : "Belum masuk.", ok: !!ingest, usedBy: ["Aktivitas volume", "AI"] },
    { id: "ksei", name: "Pemegang saham di atas 5%", origin: "KSEI melalui idx.co.id (resmi)", official: true, asOf: owners?.date ?? null, detail: owners ? `${owners.rows.length} posisi. Hanya saham tanpa warkat. Arsip bertanggal: ${od.length} tanggal${od.length ? ` (${od[0]} s/d ${od[od.length - 1]})` : ""}; arsip bertambah tiap hari mulai sekarang, tidak ada data mundur yang dikarang.` : "Belum masuk.", ok: !!owners, usedBy: ["Pemilik saham", "Detail saham", "AI"] },
    { id: "grup", name: "Profil emiten dan anak usaha", origin: "idx.co.id (resmi)", official: true, asOf: grp ? iso(grp.at) : null, detail: grp ? `${grp.companies} emiten, ${grp.links} tautan induk-anak antar emiten.` : "Belum masuk.", ok: !!grp, usedBy: ["Peta grup", "Detail saham", "AI"] },
    { id: "yahoo", name: "Harga historis harian", origin: "Yahoo Finance", official: false, asOf: null, detail: "Diambil saat saham dibuka. Sumber tidak resmi.", ok: true, usedBy: ["Detail saham (kuantitatif)", "Valuasi"] },
    { id: "fund", name: "Fundamental (laporan keuangan ringkas)", origin: "Screener TradingView", official: false, asOf: null, detail: "Periode terakhir saja; bukan laporan lengkap IDX.", ok: true, usedBy: ["Forensik", "Valuasi", "Detail saham"] },
    { id: "news", name: "Berita dan keterbukaan informasi", origin: "RSS media dan idx.co.id", official: false, asOf: null, detail: "Rangkuman AI otomatis; keterbukaan IDX berlabel resmi.", ok: true, usedBy: ["Berita", "AI", "Detail saham"] },
    { id: "brief", name: "Market Brief harian", origin: "AI atas data di atas", official: false, asOf: briefDate, detail: "Ditafsirkan AI dari angka yang dihitung sistem.", ok: !!briefDate, usedBy: ["AI"] },
  ];
  const now = Date.now(); const dayAge = (d: string | null) => (d ? Math.floor((now + 7 * 3600_000 - Date.parse(d.slice(0, 10) + "T00:00:00Z")) / 86400_000) : null);
  const msAge = (at: number | undefined) => (at ? (now - at) / 3600_000 : null);
  const chk: Record<string, string | null> = {
    flow: (dayAge(flowDates[0] ?? null) ?? 0) > 4 ? `Data terakhir ${dayAge(flowDates[0] ?? null)} hari lalu. Cek tugas terjadwal di laptop.` : null,
    broker: (dayAge(ingest?.date ?? null) ?? 0) > 4 ? `Data terakhir ${dayAge(ingest?.date ?? null)} hari lalu.` : null,
    ksei: (dayAge(owners?.date ?? null) ?? 0) > 10 ? `Data terakhir ${dayAge(owners?.date ?? null)} hari lalu.` : null,
    screener: (msAge(idx?.at) ?? 0) > 72 ? "Cache screener lebih dari 3 hari." : null,
  };
  for (const s of list) if (chk[s.id]) s.stale = chk[s.id]!;
  // Pemantauan panggilan nyata ke IDX (keberhasilan dan latensi terkini) melekat pada sumber yang berasal dari idx.co.id.
  const health = await readHealth(["idx"]).catch(() => null);
  if (health) for (const s of list) if (s.origin.includes("idx.co.id")) s.health = health.idx;
  return NextResponse.json({ sources: list });
}
