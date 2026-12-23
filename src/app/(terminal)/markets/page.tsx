"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Categories } from "@/components/markets/Categories";
import { Heatmap } from "@/components/markets/Heatmap";
import { Movers } from "@/components/markets/Movers";
import { Screener } from "@/components/markets/Screener";
import { Trending } from "@/components/markets/Trending";
import { PageIntro, Tabs } from "@/components/ui";

type Tab = "screener" | "heatmap" | "movers" | "trending" | "sectors";
const TABS: [Tab, string][] = [
  ["screener", "Screener 300"],
  ["heatmap", "Heatmap"],
  ["movers", "Gainers & Losers"],
  ["trending", "Trending"],
  ["sectors", "Sektor"],
];

const INTRO: Record<string, [string, string]> = {
  screener: ["Daftar 300 kripto teratas dengan harga, perubahan, volume, dan market cap, bisa diurutkan dan disaring.", "Klik judul kolom untuk mengurutkan. Hijau berarti naik, merah turun. Klik baris untuk membuka detail koin."],
  heatmap: ["Peta warna seluruh pasar: luas kotak mengikuti market cap, warna mengikuti perubahan harga.", "Hijau pekat naik tajam, merah pekat turun tajam, abu-abu nyaris tidak bergerak. Kotak besar penggerak utama pasar."],
  movers: ["Koin yang naik dan turun paling besar, disaring agar koin sepi tidak mendominasi.", "Lihat volume sebelum menyimpulkan: kenaikan besar dengan volume kecil mudah berbalik."],
  trending: ["Koin yang sedang paling banyak dicari dan dibicarakan saat ini.", "Trending berarti perhatian tinggi, bukan jaminan harga naik."],
  sectors: ["Sektor kripto (AI, RWA, meme, L2, dan lain-lain) dikelompokkan, dengan kekuatan tiap sektor hari ini.", "Mulai dari tampilan Kelompok, lalu pakai Gelembung atau Heatmap untuk melihat sektor mana yang memimpin."],
};

function MarketsInner() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = (TABS.find(([id]) => id === params.get("tab"))?.[0] ?? "screener") as Tab;
  const setTab = (t: Tab) => router.replace(`/markets?tab=${t}`, { scroll: false });

  return (
    <div className="flex min-h-full flex-col gap-3 p-3 sm:p-4">
      <Tabs tabs={TABS} value={tab} onChange={setTab} className="self-start max-w-full" />
      {INTRO[tab] && <PageIntro title={(TABS.find(([id]) => id === tab)?.[1] ?? "Pasar")} what={INTRO[tab][0]} read={INTRO[tab][1]} />}
      {tab === "screener" && <Screener />}
      {tab === "heatmap" && <Heatmap />}
      {tab === "movers" && <Movers />}
      {tab === "trending" && <Trending />}
      {tab === "sectors" && <Categories />}
    </div>
  );
}

/** Pasar: screener 300 kripto, heatmap, gainers/losers, trending, dan sektor. */
export default function MarketsPage() {
  return (
    <Suspense>
      <MarketsInner />
    </Suspense>
  );
}
