"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Panel, ScrollRow, Tabs } from "@/components/ui";
import { STOCKS_NAV, links, stocksGroupOf, stocksTabs, hrefParts } from "@/lib/nav";
import { HowTo } from "@/components/stocks/HowTo";
import { SourcesPanel } from "@/components/stocks/SourcesPanel";
import dynamic from "next/dynamic";
import { LazyFallback } from "@/components/LazyFallback";

const IdxScreener = dynamic(() => import("@/components/markets/IdxScreener").then((m) => m.IdxScreener), { loading: LazyFallback });
const MacroView = dynamic(() => import("@/components/macro/MacroView").then((m) => m.MacroView), { loading: LazyFallback });
const AiView = dynamic(() => import("@/components/stocks/AiView").then((m) => m.AiView), { loading: LazyFallback });
const BrokerView = dynamic(() => import("@/components/stocks/BrokerView").then((m) => m.BrokerView), { loading: LazyFallback });
const FactorView = dynamic(() => import("@/components/stocks/FactorView").then((m) => m.FactorView), { loading: LazyFallback });
const EventView = dynamic(() => import("@/components/stocks/EventView").then((m) => m.EventView), { loading: LazyFallback });
const DossierView = dynamic(() => import("@/components/stocks/DossierView").then((m) => m.DossierView), { loading: LazyFallback });
const BrokerFlowView = dynamic(() => import("@/components/stocks/BrokerFlowView").then((m) => m.BrokerFlowView), { loading: LazyFallback });
const BarangView = dynamic(() => import("@/components/stocks/BarangView").then((m) => m.BarangView), { loading: LazyFallback });
const AliranView = dynamic(() => import("@/components/stocks/AliranView").then((m) => m.AliranView), { loading: LazyFallback });
const StatementsView = dynamic(() => import("@/components/stocks/StatementsView").then((m) => m.StatementsView), { loading: LazyFallback });
const EagleView = dynamic(() => import("@/components/stocks/EagleView").then((m) => m.EagleView), { loading: LazyFallback });
const WinRateView = dynamic(() => import("@/components/stocks/WinRateView").then((m) => m.WinRateView), { loading: LazyFallback });
const InsiderView = dynamic(() => import("@/components/stocks/InsiderView").then((m) => m.InsiderView), { loading: LazyFallback });
const VerdictView = dynamic(() => import("@/components/stocks/VerdictView").then((m) => m.VerdictView), { loading: LazyFallback });
const SignalView = dynamic(() => import("@/components/stocks/SignalView").then((m) => m.SignalView), { loading: LazyFallback });
const IntelView = dynamic(() => import("@/components/stocks/IntelView").then((m) => m.IntelView), { loading: LazyFallback });
const OwnershipView = dynamic(() => import("@/components/stocks/OwnershipView").then((m) => m.OwnershipView), { loading: LazyFallback });
const TradingDesk = dynamic(() => import("@/components/stocks/TradingDesk").then((m) => m.TradingDesk), { loading: LazyFallback });
const QuantHub = dynamic(() => import("@/components/stocks/QuantHub").then((m) => m.QuantHub), { loading: LazyFallback });
const ChartView = dynamic(() => import("@/components/stocks/ChartView").then((m) => m.ChartView), { loading: LazyFallback });
const DetailView = dynamic(() => import("@/components/stocks/DetailView").then((m) => m.DetailView), { loading: LazyFallback });
const OwnersView = dynamic(() => import("@/components/stocks/OwnersView").then((m) => m.OwnersView), { loading: LazyFallback });
const GroupView = dynamic(() => import("@/components/stocks/GroupView").then((m) => m.GroupView), { loading: LazyFallback });
const FlowView = dynamic(() => import("@/components/stocks/FlowView").then((m) => m.FlowView), { loading: LazyFallback });
const ForensicsView = dynamic(() => import("@/components/stocks/ForensicsView").then((m) => m.ForensicsView), { loading: LazyFallback });
const NarrativeView = dynamic(() => import("@/components/stocks/NarrativeView").then((m) => m.NarrativeView), { loading: LazyFallback });
const CalcView = dynamic(() => import("@/components/stocks/CalcView").then((m) => m.CalcView), { loading: LazyFallback });
const MoversView = dynamic(() => import("@/components/stocks/MoversView").then((m) => m.MoversView), { loading: LazyFallback });
const NewsView = dynamic(() => import("@/components/stocks/NewsView").then((m) => m.NewsView), { loading: LazyFallback });
const OverviewView = dynamic(() => import("@/components/stocks/OverviewView").then((m) => m.OverviewView), { loading: LazyFallback });
const OpportunityView = dynamic(() => import("@/components/stocks/OpportunityView").then((m) => m.OpportunityView), { loading: LazyFallback });
const PromiseView = dynamic(() => import("@/components/stocks/PromiseView").then((m) => m.PromiseView), { loading: LazyFallback });
const PlanBoard = dynamic(() => import("@/components/plan/PlanBoard").then((m) => m.PlanBoard), { loading: LazyFallback });
const SectorView = dynamic(() => import("@/components/stocks/SectorView").then((m) => m.SectorView), { loading: LazyFallback });
const StockHub = dynamic(() => import("@/components/stocks/StockHub").then((m) => m.StockHub), { loading: LazyFallback });
const ValuationView = dynamic(() => import("@/components/stocks/ValuationView").then((m) => m.ValuationView), { loading: LazyFallback });
const VolumeView = dynamic(() => import("@/components/stocks/VolumeView").then((m) => m.VolumeView), { loading: LazyFallback });

/** Daftar tab dan kelompoknya dibaca dari menu (src/lib/nav.ts), jadi menu dan halaman tidak bisa berbeda. */
const TABS = stocksTabs();
type Tab = string;

type Status = "Tersedia" | "Sebagian" | "Belum tersedia";
/** Status jujur tiap modul. "Tersedia" hanya untuk yang sudah dibangun dan diuji; batasannya ditulis di kolom catatan. */
const MODULES: { name: string; desc: string; status: Status }[] = [
  { name: "Detail saham (quant)", desc: "Per emiten: return, volatilitas, drawdown, VaR, beta/alpha vs IHSG, tren, RSI/MACD/ATR/Bollinger, support-resistance, skor kuantitatif, fundamental, peringkat sektor. Harga historis dari Yahoo Finance (tidak resmi).", status: "Tersedia" },
  { name: "Screener IDX", desc: "Semua saham BEI: harga, perubahan, valuasi, performa; tabel dan heatmap. Sumber tidak resmi, tertunda ±10 menit.", status: "Tersedia" },
  { name: "A. AI News & Disclosure", desc: "Berita RSS dan keterbukaan informasi IDX diambil otomatis, lalu dirangkum AI beserta ticker, sentimen, dan materialitas (tab Berita dan AI). Teks lain bisa ditempel sebagai tambahan. AI butuh kunci API aktif.", status: "Tersedia" },
  { name: "B. Financial Forensics", desc: "Otomatis (satu periode): Altman Z″, kualitas laba, leverage, likuiditas dari fundamental screener. Beneish dan Piotroski penuh butuh dua tahun laporan: tersedia di mode lanjutan (isi manual).", status: "Sebagian" },
  { name: "C. Smart Money", desc: "Arus asing per saham (riwayat 25 hari) dan total transaksi per broker dari idx.co.id, terisi otomatis tiap sore (tab Arus asing dan Aktivitas volume). Siapa membeli saham tertentu (broker summary per saham) tidak tersedia gratis.", status: "Sebagian" },
  { name: "Kalkulator investasi", desc: "Average saham, rights issue (TERP/HMETD), recovery, dividen bola salju, alokasi dana. Murni hitungan dari angka yang diisi.", status: "Tersedia" },
  { name: "Top Gainer/Loser & Market Scanner", desc: "Gainer/loser dengan filter sektor, nilai transaksi, dan harga; scanner berdasarkan gerak, nilai, volume relatif. Dari data screener, tertunda ±10 menit.", status: "Tersedia" },
  { name: "Laporan Keuangan", desc: "Laba rugi, neraca, dan arus kas per kuartal: grafik tren, 10 pemeriksaan kualitas dengan penjelasan awam, skor kesehatan laporan, dan sambungan ke valuasi, arus, kepemilikan, dan Quant. Sumber gratis tidak resmi (Yahoo); cakupan emiten bisa terbatas.", status: "Tersedia" },
  { name: "Eagle Eye", desc: "Konfluensi lintas alat untuk semua saham likuid: Penilaian, Quant, Insider, pola dana, asing, sektor, setup. Bobot mengikuti bukti statistik tiap alat; meja analisis memuat bandarmologi dan inventory broker.", status: "Tersedia" },
  { name: "Aliran Dana", desc: "Feed ala on-chain dari ringkasan harian IDX: asing masuk/keluar, penyerapan, transaksi blok, dompet saham, tersambung ke KSEI dan Penilaian. Nilai asing perkiraan; butuh minimal 5 hari data ingest.", status: "Tersedia" },
  { name: "Hitung Barang", desc: "Otomatis memperkirakan lot yang bersih diakumulasi atau didistribusi (volume dan arah harga) dan membandingkannya dengan pembagian saham KSEI (pemegang >5% dan sisa beredar, batas atas). Perkiraan, bukan identitas bandar.", status: "Tersedia" },
  { name: "Broker Activity, Bandarmology, Retail Behavior", desc: "Tab Broker: transaksi tiap broker per hari (peringkat, porsi, ukuran rata-rata transaksi, lonjakan), broker stalker (pola satu broker dari hari ke hari), dan inventory asing per saham. Tab Broker Flow berisi inventory dan broker pengendali, broker stalker, fase aliran dana, HAKA/HAKI, rotasi sektor, dan musiman; bagian yang butuh broker summary per saham atau tick menunggu feed EOD (penerima data sudah siap, mode simulasi berlabel untuk mencoba). Tab Bandar & ritel mendeteksi pola akumulasi, distribusi, jejak pelaku besar, dan ritel dari harga, volume, ukuran transaksi, dan arus asing (deteksi pola, bukan identitas pelaku). Broker summary PER SAHAM (siapa menumpuk saham apa) butuh data berlisensi dan tidak ditampilkan agar tidak menyesatkan.", status: "Sebagian" },
  { name: "Conglomerate Mapping", desc: "Peta anak usaha tiap emiten dari profil IDX (tab Peta grup) dan pemegang saham di atas 5% dari KSEI: siapa pemilik besar, asing atau lokal, portofolio satu investor lintas emiten, dan perubahan harian (tab Pemilik saham). Grup keluarga yang memakai banyak entitas berbeda tidak otomatis tergabung.", status: "Tersedia" },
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
  const tab: Tab = TABS.find(([id]) => id === params.get("tab"))?.[0] ?? "ringkasan";
  const group = stocksGroupOf(tab) ?? STOCKS_NAV[0];
  const groupTabs = TABS.filter(([id]) => links(group).some((l) => hrefParts(l.href).tab === id));
  const groups = STOCKS_NAV.map((c) => {
    const first = links(c).find((l) => hrefParts(l.href).path === "/stocks");
    return first ? { c, tab: hrefParts(first.href).tab as string } : null;
  }).filter((g): g is { c: (typeof STOCKS_NAV)[number]; tab: string } => !!g);
  const setTab = (t: Tab) => router.replace(`/stocks?tab=${t}`, { scroll: false });
  const done = MODULES.filter((m) => m.status === "Tersedia").length;

  return (
    <div className="flex min-h-full flex-col gap-3 p-3 sm:p-4">
      <ScrollRow aria-label="Kelompok fitur saham" className="flex gap-1.5">
        {groups.map(({ c, tab: first }) => {
          const Icon = c.icon;
          const on = c.id === group.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setTab(on ? tab : first)}
              aria-current={on}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition ${on ? "border-tick/50 bg-tick/15 text-tick" : "border-line bg-panel/70 text-fg-dim hover:text-fg"}`}
            >
              <Icon size={14} aria-hidden />
              {c.label}
            </button>
          );
        })}
      </ScrollRow>
      {group.desc && <p className="-mt-1 px-1 text-[12.5px] text-fg-dim">{group.desc}</p>}
      {groupTabs.length > 1 && <Tabs tabs={groupTabs} value={tab} onChange={setTab} className="max-w-full self-start" />}
      {tab === "screener" && <IdxScreener />}
      {tab === "ai" && <AiView />}
      {tab === "grafik" && <ChartView />}
      <HowTo tab={tab} title={TABS.find(([id]) => id === tab)?.[1]} />
      {tab === "meja" && <TradingDesk />}
      {tab === "eagle" && <EagleView />}
      {tab === "aliran" && <AliranView />}
      {tab === "barang" && <BarangView />}
      {tab === "lapkeu" && <StatementsView />}
      {tab === "nilai" && <VerdictView />}
      {tab === "insider" && <InsiderView />}
      {tab === "winrate" && <WinRateView />}
      {tab === "quant" && <QuantHub />}
      {tab === "sinyal" && <SignalView />}
      {tab === "bflow" && <BrokerFlowView />}
      {tab === "faktor" && <FactorView />}
      {tab === "event" && <EventView />}
      {tab === "dossier" && <DossierView />}
      {tab === "detail" && <DetailView />}
      {tab === "sektor" && <SectorView />}
      {tab === "saham" && <StockHub />}
      {tab === "plan" && <PlanBoard initialMarket="stock" onOpenStock={(c) => router.push(`/stocks?tab=saham&kode=${c}`)} />}
      {tab === "volume" && <VolumeView />}
      {tab === "arus" && <FlowView />}
      {tab === "broker" && <BrokerView />}
      {tab === "peluang" && <OpportunityView />}
      {tab === "valuasi" && <ValuationView />}
      {tab === "forensik" && <ForensicsView />}
      {tab === "berita" && <NewsView />}
      {tab === "makro" && <MacroView basePath="/stocks" param="m" fixed={{ tab: "makro" }} />}
      {tab === "movers" && <MoversView />}
      {tab === "kalkulator" && <CalcView />}
      {tab === "janji" && <PromiseView />}
      {tab === "narasi" && <NarrativeView />}
      {tab === "pemilik" && <OwnersView />}
      {tab === "kepemilikan" && <OwnershipView />}
      {tab === "intel" && <IntelView />}
      {tab === "grup" && <GroupView />}
      {tab === "ringkasan" && <OverviewView />}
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
      {tab === "modul" && <SourcesPanel />}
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
