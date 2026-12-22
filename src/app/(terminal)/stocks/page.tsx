"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { IdxScreener } from "@/components/markets/IdxScreener";
import { Panel, Tabs } from "@/components/ui";
import { MacroView } from "@/components/macro/MacroView";
import { AiView } from "@/components/stocks/AiView";
import { DetailView } from "@/components/stocks/DetailView";
import { FlowView } from "@/components/stocks/FlowView";
import { ForensicsView } from "@/components/stocks/ForensicsView";
import { NarrativeView } from "@/components/stocks/NarrativeView";
import { CalcView } from "@/components/stocks/CalcView";
import { MoversView } from "@/components/stocks/MoversView";
import { NewsView } from "@/components/stocks/NewsView";
import { OpportunityView } from "@/components/stocks/OpportunityView";
import { PromiseView } from "@/components/stocks/PromiseView";
import { SectorView } from "@/components/stocks/SectorView";
import { ValuationView } from "@/components/stocks/ValuationView";
import { VolumeView } from "@/components/stocks/VolumeView";

type Tab = "ai" | "ringkasan" | "detail" | "screener" | "sektor" | "volume" | "peluang" | "valuasi" | "forensik" | "berita" | "janji" | "narasi" | "arus" | "makro" | "movers" | "kalkulator" | "modul";
const TABS: [Tab, string][] = [
  ["ringkasan", "Ringkasan"],
  ["ai", "AI"],
  ["screener", "Screener IDX"],
  ["detail", "Detail saham"],
  ["sektor", "Sektor"],
  ["volume", "Aktivitas volume"],
  ["arus", "Arus asing"],
  ["peluang", "Opportunity"],
  ["valuasi", "Valuasi"],
  ["forensik", "Forensik"],
  ["makro", "Makroekonomi"],
  ["movers", "Top Movers"],
  ["kalkulator", "Kalkulator"],
  ["berita", "Berita"],
  ["janji", "Janji manajemen"],
  ["narasi", "Narasi vs realitas"],
  ["modul", "Status modul"],
];

type Status = "Tersedia" | "Sebagian" | "Belum tersedia";
/** Status jujur tiap modul. "Tersedia" hanya untuk yang sudah dibangun dan diuji; batasannya ditulis di kolom catatan. */
const MODULES: { name: string; desc: string; status: Status }[] = [
  { name: "Detail saham (quant)", desc: "Per emiten: return, volatilitas, drawdown, VaR, beta/alpha vs IHSG, tren, RSI/MACD/ATR/Bollinger, support-resistance, skor kuantitatif, fundamental, peringkat sektor. Harga historis dari Yahoo Finance (tidak resmi).", status: "Tersedia" },
  { name: "Screener IDX", desc: "Semua saham BEI: harga, perubahan, valuasi, performa; tabel dan heatmap. Sumber tidak resmi, tertunda ±10 menit.", status: "Tersedia" },
  { name: "A. AI News & Disclosure", desc: "Berita RSS + ringkasan AI, dan analisis teks keterbukaan informasi yang ditempel pengguna (tab AI). Pengambilan otomatis dari BEI belum ada. AI butuh kunci API aktif.", status: "Sebagian" },
  { name: "B. Financial Forensics", desc: "Otomatis (satu periode): Altman Z″, kualitas laba, leverage, likuiditas dari fundamental screener. Beneish dan Piotroski penuh butuh dua tahun laporan: tersedia di mode lanjutan (isi manual).", status: "Sebagian" },
  { name: "C. Smart Money", desc: "Arus asing dan aktivitas tak biasa per saham dari Ringkasan Saham IDX yang diunggah pengguna (tab Arus asing). Broker summary per saham belum ada.", status: "Sebagian" },
  { name: "Kalkulator investasi", desc: "Average saham, rights issue (TERP/HMETD), recovery, dividen bola salju, alokasi dana. Murni hitungan dari angka yang diisi.", status: "Tersedia" },
  { name: "Top Gainer/Loser & Market Scanner", desc: "Gainer/loser dengan filter sektor, nilai transaksi, dan harga; scanner berdasarkan gerak, nilai, volume relatif. Dari data screener, tertunda ±10 menit.", status: "Tersedia" },
  { name: "Broker Activity, Bandarmology, Retail Behavior", desc: "Butuh data broker summary per saham yang berlisensi (BEI/penyedia data) dan belum tersambung. Tidak ditampilkan agar tidak menyesatkan; tab Aktivitas volume hanya proksi volume.", status: "Belum tersedia" },
  { name: "Conglomerate Mapping", desc: "Butuh data kepemilikan/grup usaha resmi (KSEI/laporan tahunan) yang belum tersambung. Klasifikasi sektor tersedia di Screener dan Sektor.", status: "Belum tersedia" },
  { name: "D. Sector Intelligence", desc: "Kekuatan relatif, breadth, PER/PBV median, dan fase tiap sektor dari data screener.", status: "Tersedia" },
  { name: "E. Valuation", desc: "Otomatis: DCF, reverse DCF, PER/PBV sektor, PBV wajar (ROE), skenario Bear/Base/Bull; asumsi sistem ditampilkan dan bisa diubah di mode lanjutan.", status: "Tersedia" },
  { name: "F. Opportunity Finder", desc: "Skor transparan (value, momentum, dividen, likuiditas, RSI) dengan alasan dan risiko. Dari data screener, tanpa fundamental mendalam.", status: "Tersedia" },
  { name: "G. Management Promise Tracker", desc: "Ekstraksi target dari teks publikasi resmi yang ditempel, pembandingan realisasi, dan Credibility Score. Dokumen tidak diambil otomatis; realisasi diisi pengguna; tersimpan di browser.", status: "Sebagian" },
  { name: "H. Narrative vs Reality", desc: "Eksposur bisnis nyata vs intensitas narasi untuk AI, EV, nikel, data center, energi terbarukan. Bukti segmen, kontrak, capex, kapasitas diisi dari dokumen resmi.", status: "Sebagian" },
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
      {tab === "ai" && <AiView />}
      {tab === "detail" && <DetailView />}
      {tab === "sektor" && <SectorView />}
      {tab === "volume" && <VolumeView />}
      {tab === "arus" && <FlowView />}
      {tab === "peluang" && <OpportunityView />}
      {tab === "valuasi" && <ValuationView />}
      {tab === "forensik" && <ForensicsView />}
      {tab === "berita" && <NewsView />}
      {tab === "makro" && <MacroView basePath="/stocks" param="m" fixed={{ tab: "makro" }} />}
      {tab === "movers" && <MoversView />}
      {tab === "kalkulator" && <CalcView />}
      {tab === "janji" && <PromiseView />}
      {tab === "narasi" && <NarrativeView />}
      {tab === "ringkasan" && (
        <div className="grid gap-3 lg:grid-cols-2">
          <Panel title="AQUANT STOCKS" meta="beta">
            <div className="space-y-2 p-4 text-fg-dim">
              <p>
                Ekosistem saham Bursa Efek Indonesia. <b className="text-fg">{done} dari {MODULES.length}</b> modul tersedia penuh, {MODULES.filter((m) => m.status === "Sebagian").length} sebagian,.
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
