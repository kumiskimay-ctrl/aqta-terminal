"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Panel, ScrollRow, Tabs } from "@/components/ui";
import { STOCKS_NAV, links, stocksGroupOf, stocksTabs, hrefParts } from "@/lib/nav";
import { HowTo } from "@/components/stocks/HowTo";
import dynamic from "next/dynamic";
import { LazyFallback } from "@/components/LazyFallback";

const IdxScreener = dynamic(() => import("@/components/markets/IdxScreener").then((m) => m.IdxScreener), { loading: LazyFallback });
const MacroView = dynamic(() => import("@/components/macro/MacroView").then((m) => m.MacroView), { loading: LazyFallback });
const AiView = dynamic(() => import("@/components/stocks/AiView").then((m) => m.AiView), { loading: LazyFallback });
const FactorView = dynamic(() => import("@/components/stocks/FactorView").then((m) => m.FactorView), { loading: LazyFallback });
const EventView = dynamic(() => import("@/components/stocks/EventView").then((m) => m.EventView), { loading: LazyFallback });
const DossierView = dynamic(() => import("@/components/stocks/DossierView").then((m) => m.DossierView), { loading: LazyFallback });
const BarangView = dynamic(() => import("@/components/stocks/BarangView").then((m) => m.BarangView), { loading: LazyFallback });
const AliranView = dynamic(() => import("@/components/stocks/AliranView").then((m) => m.AliranView), { loading: LazyFallback });
const StatementsView = dynamic(() => import("@/components/stocks/StatementsView").then((m) => m.StatementsView), { loading: LazyFallback });
const AgreementView = dynamic(() => import("@/components/stocks/AgreementView").then((m) => m.AgreementView), { loading: LazyFallback });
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
      {tab === "selaras" && <AgreementView />}
      {tab === "aliran" && <AliranView />}
      {tab === "barang" && <BarangView />}
      {tab === "lapkeu" && <StatementsView />}
      {tab === "nilai" && <VerdictView />}
      {tab === "insider" && <InsiderView />}
      {tab === "winrate" && <WinRateView />}
      {tab === "quant" && <QuantHub />}
      {tab === "sinyal" && <SignalView />}
      {tab === "faktor" && <FactorView />}
      {tab === "event" && <EventView />}
      {tab === "dossier" && <DossierView />}
      {tab === "detail" && <DetailView />}
      {tab === "sektor" && <SectorView />}
      {tab === "saham" && <StockHub />}
      {tab === "plan" && <PlanBoard initialMarket="stock" lockMarket onOpenStock={(c) => router.push(`/stocks?tab=saham&kode=${c}`)} />}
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
      {tab === "pemilik" && <OwnersView />}
      {tab === "kepemilikan" && <OwnershipView />}
      {tab === "intel" && <IntelView />}
      {tab === "grup" && <GroupView />}
      {tab === "ringkasan" && <OverviewView />}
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
