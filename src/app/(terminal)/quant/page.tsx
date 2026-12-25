"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { QuantStart, TabGuide, type QTab } from "@/components/quant/Guide";
import { Tabs } from "@/components/ui";
import { useTerminal } from "@/lib/store";
import dynamic from "next/dynamic";
import { LazyFallback } from "@/components/LazyFallback";

const LabTab = dynamic(() => import("@/components/quant/LabTab").then((m) => m.LabTab), { loading: LazyFallback });
const EventsTab = dynamic(() => import("@/components/quant/EventsView").then((m) => m.EventsTab), { loading: LazyFallback });
const CarryTab = dynamic(() => import("@/components/quant/MarketTabs").then((m) => m.CarryTab), { loading: LazyFallback });
const DataTab = dynamic(() => import("@/components/quant/MarketTabs").then((m) => m.DataTab), { loading: LazyFallback });
const PairsTab = dynamic(() => import("@/components/quant/MarketTabs").then((m) => m.PairsTab), { loading: LazyFallback });
const VolTab = dynamic(() => import("@/components/quant/MarketTabs").then((m) => m.VolTab), { loading: LazyFallback });
const ConnectedTab = dynamic(() => import("@/components/quant/ConnectedView").then((m) => m.ConnectedTab), { loading: LazyFallback });
const PortfolioTab = dynamic(() => import("@/components/quant/PortfolioView").then((m) => m.PortfolioTab), { loading: LazyFallback });
const MicroTab = dynamic(() => import("@/components/quant/MicroView").then((m) => m.MicroTab), { loading: LazyFallback });

type Tab = QTab;
const TABS: [Tab, string][] = [
  ["start", "Mulai"],
  ["momentum", "Tren & Momentum"],
  ["pairs", "Pair Trading"],
  ["carry", "Funding & Basis"],
  ["vol", "Risiko & Volatilitas"],
  ["micro", "Order Book & Arus"],
  ["events", "Studi Peristiwa"],
  ["connected", "Intelijen Terhubung"],
  ["portfolio", "Portofolio"],
  ["lab", "Uji Strategi"],
  ["data", "Status Data"],
];

function Inner() {
  const { asset, run } = useTerminal();
  const params = useSearchParams();
  const router = useRouter();
  const rawTab = params.get("tab");
  const tab = (TABS.find(([id]) => id === rawTab)?.[0] ?? "start") as Tab;
  const coin = (params.get("coin") ?? (asset.cls === "crypto" ? asset.base : "BTC")).toUpperCase().replace(/USDT$/, "");
  // Keputusan AI sudah digabung ke halaman AI Analyst (teknikal + quant dalam satu).
  useEffect(() => {
    if (rawTab === "decision") router.replace(`/analyst?tab=analyst&coin=${encodeURIComponent(coin)}`, { scroll: false });
  }, [rawTab, coin, router]);
  const go = (t: Tab, c = coin) => router.replace(`/quant?tab=${t}&coin=${encodeURIComponent(c)}`, { scroll: false });
  const setCoin = (c: string) => {
    run({ type: "setTicker", symbol: c });
    go(tab, c);
  };
  return (
    <div className="flex flex-col gap-3 p-3 sm:p-4">
      <Tabs tabs={TABS} value={tab} onChange={(t) => go(t)} className="self-start max-w-full overflow-x-auto" />
      {tab !== "start" && <TabGuide id={tab} />}
      {tab === "start" && <QuantStart coin={coin} setCoin={setCoin} go={(t) => go(t)} />}
      {tab === "momentum" && <LabTab allowed={["tsmom", "xsmom", "rotation"]} coin={coin} />}
      {tab === "pairs" && <PairsTab />}
      {tab === "carry" && <CarryTab coin={coin} />}
      {tab === "vol" && <VolTab coin={coin} />}
      {tab === "micro" && <MicroTab coin={coin} />}
      {tab === "events" && <EventsTab coin={coin} />}
      {tab === "connected" && <ConnectedTab coin={coin} />}
      {tab === "portfolio" && <PortfolioTab coin={coin} />}
      {tab === "lab" && <LabTab allowed={["tsmom", "xsmom", "rotation", "pairs", "carry", "cvd"]} coin={coin} />}
      {tab === "data" && <DataTab />}
      <p className="px-1 text-[11px] text-fg-faint">Quant Lab: perhitungan dari data publik nyata, dievaluasi out-of-sample. Bukan saran investasi; tidak ada eksekusi order ke bursa.</p>
    </div>
  );
}

/** Quant Lab: statistical arbitrage, carry, momentum, volatilitas, microstructure, event study, dan backtest walk-forward. */
export default function QuantPage() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
