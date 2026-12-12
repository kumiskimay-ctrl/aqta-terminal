"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Alerts } from "@/components/tools/Alerts";
import { Backtest } from "@/components/tools/Backtest";
import { Calculators } from "@/components/tools/Calculators";
import { Journal } from "@/components/tools/Journal";
import { Paper } from "@/components/tools/Paper";
import { Tabs } from "@/components/ui";

type Tab = "calc" | "journal" | "alerts" | "backtest" | "paper";
const TABS: [Tab, string][] = [
  ["calc", "Kalkulator"],
  ["paper", "Paper Trading"],
  ["backtest", "Backtest"],
  ["journal", "Jurnal"],
  ["alerts", "Alert harga"],
];

function Inner() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = (TABS.find(([id]) => id === params.get("tab"))?.[0] ?? "calc") as Tab;
  const q = (k: string) => params.get(k) ?? undefined;

  return (
    <div className="flex flex-col gap-3 p-3 sm:p-4">
      <Tabs tabs={TABS} value={tab} onChange={(t) => router.replace(`/tools?tab=${t}`, { scroll: false })} className="self-start max-w-full" />
      {tab === "calc" && <Calculators init={{ side: q("side"), entry: q("entry"), sl: q("sl"), tp: q("tp") }} />}
      {tab === "paper" && <Paper init={{ coin: q("coin"), side: q("side"), sl: q("sl"), tp: q("tp") }} />}
      {tab === "backtest" && <Backtest />}
      {tab === "journal" && <Journal />}
      {tab === "alerts" && <Alerts />}
    </div>
  );
}

/** Tools trading: kalkulator, paper trading, backtest, jurnal, alert harga. */
export default function ToolsPage() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
