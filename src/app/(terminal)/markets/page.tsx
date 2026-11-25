"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Categories } from "@/components/markets/Categories";
import { Heatmap } from "@/components/markets/Heatmap";
import { Movers } from "@/components/markets/Movers";
import { Screener } from "@/components/markets/Screener";
import { Trending } from "@/components/markets/Trending";
import { IdxScreener } from "@/components/markets/IdxScreener";
import { Tabs } from "@/components/ui";

type Tab = "screener" | "heatmap" | "movers" | "trending" | "sectors" | "idx";
const TABS: [Tab, string][] = [
  ["screener", "Screener 300"],
  ["heatmap", "Heatmap"],
  ["movers", "Gainers & Losers"],
  ["trending", "Trending"],
  ["sectors", "Sektor"],
  ["idx", "Saham IDX"],
];

function MarketsInner() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = (TABS.find(([id]) => id === params.get("tab"))?.[0] ?? "screener") as Tab;
  const setTab = (t: Tab) => router.replace(`/markets?tab=${t}`, { scroll: false });

  return (
    <div className="flex min-h-full flex-col gap-3 p-3 sm:p-4">
      <Tabs tabs={TABS} value={tab} onChange={setTab} className="self-start max-w-full" />
      {tab === "screener" && <Screener />}
      {tab === "heatmap" && <Heatmap />}
      {tab === "movers" && <Movers />}
      {tab === "trending" && <Trending />}
      {tab === "sectors" && <Categories />}
      {tab === "idx" && <IdxScreener />}
    </div>
  );
}

/** Pasar: screener 300 kripto, heatmap, gainers/losers, trending, sektor, dan saham IDX. */
export default function MarketsPage() {
  return (
    <Suspense>
      <MarketsInner />
    </Suspense>
  );
}
