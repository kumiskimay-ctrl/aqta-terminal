"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Megaphone, Radar, Waves } from "lucide-react";
import { Suspense, type ReactNode } from "react";
import { Buzz } from "@/components/alerts/Buzz";
import { LiveFeed } from "@/components/alerts/LiveFeed";
import { MemeRadar } from "@/components/alerts/MemeRadar";
import { WhalePositions } from "@/components/alerts/WhalePositions";
import { Tabs } from "@/components/ui";

type Tab = "feed" | "positions" | "memes" | "buzz";
const ic = "size-3.5 opacity-80";
const label = (icon: ReactNode, text: string) => (
  <>
    {icon}
    {text}
  </>
);
const TABS: [Tab, ReactNode][] = [
  ["feed", label(<Waves className={ic} aria-hidden />, "Live whale feed")],
  ["positions", "Posisi whale"],
  ["memes", label(<Radar className={ic} aria-hidden />, "Radar memecoin")],
  ["buzz", label(<Megaphone className={ic} aria-hidden />, "Buzz influencer")],
];

function Inner() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = (TABS.find(([id]) => id === params.get("tab"))?.[0] ?? "feed") as Tab;
  return (
    <div className="flex flex-col gap-3 p-3 sm:p-4">
      <Tabs tabs={TABS} value={tab} onChange={(t) => router.replace(`/alerts?tab=${t}`, { scroll: false })} className="self-start max-w-full" />
      {tab === "feed" && <LiveFeed />}
      {tab === "positions" && <WhalePositions />}
      {tab === "memes" && <MemeRadar />}
      {tab === "buzz" && <Buzz />}
    </div>
  );
}

/** Whale & Alert: posisi whale, trade besar, transfer on-chain, radar memecoin, buzz influencer. */
export default function AlertsPage() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
