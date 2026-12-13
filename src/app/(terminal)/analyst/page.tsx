"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AnalystTab } from "@/components/analyst/AnalystTab";
import { BriefTab } from "@/components/analyst/BriefTab";
import { ScannerTab } from "@/components/analyst/ScannerTab";
import { QuantTab } from "@/components/analyst/QuantTab";
import { Tabs } from "@/components/ui";
import { WhaleIntel } from "@/components/whales/WhaleIntel";
import { useTerminal } from "@/lib/store";

type Tab = "quant" | "whale" | "analyst" | "scanner" | "brief";
const TABS: [Tab, string][] = [
  ["analyst", "AI Analyst"],
  ["quant", "Quant Research"],
  ["whale", "Whale Intel"],
  ["scanner", "Scanner semua pair"],
  ["brief", "Ringkasan AI"],
];

function Inner() {
  const { asset, run } = useTerminal();
  const params = useSearchParams();
  const router = useRouter();
  const tab = (TABS.find(([id]) => id === params.get("tab"))?.[0] ?? "analyst") as Tab;
  const coin = (params.get("coin") ?? (asset.cls === "crypto" ? asset.base : "BTC")).toUpperCase().replace(/USDT$/, "");

  const pick = (c: string) => {
    run({ type: "setTicker", symbol: c });
    router.replace(`/analyst?tab=analyst&coin=${encodeURIComponent(c)}`, { scroll: false });
  };

  return (
    <div className="flex flex-col gap-3 p-3 sm:p-4">
      <Tabs tabs={TABS} value={tab} onChange={(t) => router.replace(`/analyst?tab=${t}&coin=${coin}`, { scroll: false })} className="self-start max-w-full" />
      {tab === "analyst" && <AnalystTab initialCoin={coin} />}
      {tab === "quant" && <QuantTab coin={coin} />}
      {tab === "whale" && <WhaleIntel coin={coin} />}
      {tab === "scanner" && <ScannerTab onPick={pick} />}
      {tab === "brief" && <BriefTab onPick={pick} />}
      <p className="px-1 text-[11px] text-fg-faint">Alat bantu analisis dari data publik. Bukan saran investasi; tidak ada eksekusi order ke bursa.</p>
    </div>
  );
}

/** AI Analyst, scanner semua pair, dan ringkasan AI real-time. */
export default function AnalystPage() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
