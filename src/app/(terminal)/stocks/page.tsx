"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { IdxScreener } from "@/components/markets/IdxScreener";
import { Panel, Tabs } from "@/components/ui";
import { ForensicsView } from "@/components/stocks/ForensicsView";
import { NewsView } from "@/components/stocks/NewsView";
import { OpportunityView } from "@/components/stocks/OpportunityView";
import { SectorView } from "@/components/stocks/SectorView";
import { ValuationView } from "@/components/stocks/ValuationView";
import { VolumeView } from "@/components/stocks/VolumeView";

type Tab = "ringkasan" | "screener" | "sektor" | "volume" | "peluang" | "valuasi" | "forensik" | "berita" | "modul";
const TABS: [Tab, string][] = [
  ["ringkasan", "Ringkasan"],
  ["screener", "Screener IDX"],
  ["sektor", "Sektor"],
  ["volume", "Aktivitas volume"],
  ["peluang", "Opportunity"],
  ["valuasi", "Valuasi"],
  ["forensik", "Forensik"],
  ["berita", "Berita"],
  ["modul", "Status modul"],
];

type Status = "Tersedia" | "Sebagian" | "Belum tersedia";
/** Status jujur tiap modul. "Tersedia" hanya untuk yang sudah dibangun dan diuji; batasannya ditulis di kolom catatan. */
const MODULES: { name: string; desc: string; status: Status }[] = [
  { name: "Screener IDX", desc: "Semua saham BEI: harga, perubahan, valuasi, performa; tabel dan heatmap. Sumber tidak resmi, tertunda ±10 menit.", status: "Tersedia" },
  { name: "A. AI News & Disclosure", desc: "Berita dari RSS publik dengan topik dan kode saham berbasis aturan kata kunci. Keterbukaan informasi resmi BEI belum terintegrasi. Tanpa LLM.", status: "Sebagian" },
  { name: "B. Financial Forensics", desc: "Beneish M-Score, Altman Z, Piotroski F, kualitas laba. Angka laporan keuangan diketik pengguna karena belum ada sumber data berlisensi.", status: "Tersedia" },
  { name: "C. Smart Money", desc: "Broker summary dan arus asing membutuhkan data berlisensi dan belum tersambung. Yang ada hanya proksi volume tak biasa di tab Aktivitas volume.", status: "Belum tersedia" },
  { name: "D. Sector Intelligence", desc: "Kekuatan relatif, breadth, PER/PBV median, dan fase tiap sektor dari data screener.", status: "Tersedia" },
  { name: "E. Valuation", desc: "DCF, reverse DCF, PER/PBV/EV-EBITDA, dan skenario Bear/Base/Bull. Hitungan deterministik dari input pengguna.", status: "Tersedia" },
  { name: "F. Opportunity Finder", desc: "Skor transparan (value, momentum, dividen, likuiditas, RSI) dengan alasan dan risiko. Dari data screener, tanpa fundamental mendalam.", status: "Tersedia" },
];
const STATUS_CLS: Record<Status, string> = { Tersedia: "text-up", Sebagian: "text-warn", "Belum tersedia": "text-fg-faint" };

function StocksInner() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = (TABS.find(([id]) => id === params.get("tab"))?.[0] ?? "ringkasan") as Tab;
  const setTab = (t: Tab) => router.replace(`/stocks?tab=${t}`, { scroll: false });
  const done = MODULES.filter((m) => m.status === "Tersedia").length;

  return (
    <div className="flex min-h-full flex-col gap-3 p-3 sm:p-4">
      <Tabs tabs={TABS} value={tab} onChange={setTab} className="max-w-full self-start" />
      {tab === "screener" && <IdxScreener />}
      {tab === "sektor" && <SectorView />}
      {tab === "volume" && <VolumeView />}
      {tab === "peluang" && <OpportunityView />}
      {tab === "valuasi" && <ValuationView />}
      {tab === "forensik" && <ForensicsView />}
      {tab === "berita" && <NewsView />}
      {tab === "ringkasan" && (
        <div className="grid gap-3 lg:grid-cols-2">
          <Panel title="AQUANT STOCKS" meta="beta">
            <div className="space-y-2 p-4 text-fg-dim">
              <p>
                Ekosistem saham Bursa Efek Indonesia. <b className="text-fg">{done} dari {MODULES.length}</b> modul tersedia penuh, 1 sebagian, dan 1 belum tersedia (Smart Money, butuh data berlisensi).
              </p>
              <p>Analisis memakai aturan dan rumus yang bisa diperiksa, tanpa LLM. Setiap panel menyebut sumber dan keterlambatan datanya.</p>
            </div>
          </Panel>
          <Panel title="Sumber & keterlambatan data">
            <ul className="space-y-2 p-4 text-fg-dim">
              <li><b className="text-fg">Sumber:</b> endpoint screener publik TradingView (tidak resmi, tanpa lisensi redistribusi BEI).</li>
              <li><b className="text-fg">Keterlambatan:</b> harga tertunda sekitar 10 menit. Ini bukan data real-time.</li>
              <li><b className="text-fg">Pembaruan:</b> cache 2 menit; waktu pembaruan terakhir tertera di tiap panel.</li>
              <li><b className="text-fg">Catatan:</b> sumber bisa berhenti kapan saja. Sebelum dibuka ke publik luas perlu penyedia data berlisensi.</li>
            </ul>
          </Panel>
        </div>
      )}
      {tab === "modul" && (
        <Panel title="Status modul" meta={`${done}/${MODULES.length} tersedia penuh`}>
          <ul className="divide-y divide-line/70">
            {MODULES.map((m) => (
              <li key={m.name} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-medium">{m.name}</p>
                  <p className="text-fg-dim">{m.desc}</p>
                </div>
                <span className={`chip shrink-0 ${STATUS_CLS[m.status]}`}>{m.status}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

export default function StocksPage() {
  return (
    <Suspense>
      <StocksInner />
    </Suspense>
  );
}
