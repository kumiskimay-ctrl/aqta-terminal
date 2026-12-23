"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Megaphone, Radar, Waves } from "lucide-react";
import { Suspense, type ReactNode } from "react";
import { Buzz } from "@/components/alerts/Buzz";
import { LiveFeed } from "@/components/alerts/LiveFeed";
import { MemeRadar } from "@/components/alerts/MemeRadar";
import { WhalePositions } from "@/components/alerts/WhalePositions";
import { PushPanel } from "@/components/alerts/PushPanel";
import { PageIntro, Tabs } from "@/components/ui";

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

const INTRO: Record<string, [string, string]> = {
  feed: ["Aliran transaksi dan posisi besar (whale) secara langsung, dengan notifikasi yang bisa diatur santai.", "Pilih ambang nilai supaya hanya event besar yang tampil. Titik hijau berarti beli atau long, merah jual atau short."],
  positions: ["Posisi long dan short milik trader besar yang sedang terbuka.", "Perhatikan sisi mana yang mendominasi, tetapi ingat satu whale bisa salah."],
  memes: ["Radar memecoin baru yang mulai ramai, lengkap dengan tanda risikonya.", "Memecoin sangat berisiko; cek likuiditas dan pemegang terbesar sebelum apa pun."],
  buzz: ["Koin yang sedang ramai disebut influencer dan media sosial.", "Keramaian bisa datang setelah harga naik; gunakan sebagai petunjuk, bukan sinyal beli."],
};

function Inner() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = (TABS.find(([id]) => id === params.get("tab"))?.[0] ?? "feed") as Tab;
  return (
    <div className="flex flex-col gap-3 p-3 sm:p-4">
      <Tabs tabs={TABS} value={tab} onChange={(t) => router.replace(`/alerts?tab=${t}`, { scroll: false })} className="self-start max-w-full" />
      {INTRO[tab] && <PageIntro title={(TABS.find(([id]) => id === tab)?.[1] as string | undefined) ?? "Alert"} what={INTRO[tab][0]} read={INTRO[tab][1]} />}
      <PushPanel />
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
