"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AnalystTab } from "@/components/analyst/AnalystTab";
import { BriefTab } from "@/components/analyst/BriefTab";
import { PlanBoard } from "@/components/plan/PlanBoard";
import { ScannerTab } from "@/components/analyst/ScannerTab";
import { PageIntro, Tabs } from "@/components/ui";
import { useTerminal } from "@/lib/store";

type Tab = "analyst" | "board" | "scanner" | "brief";
const TABS: [Tab, string][] = [
  ["analyst", "Analisis koin"],
  ["board", "Papan sinyal"],
  ["scanner", "Scanner semua pair"],
  ["brief", "Ringkasan AI"],
];

const INTRO: Record<string, [string, string, string]> = {
  analyst: ["AI Analyst", "Satu halaman untuk satu koin: penilaian akhir (naik, turun, atau tunggu) dari dua cara menilai, yaitu grafik harga dan statistik masa lalu, ditambah keadaan sekitar pasar.", "Baca kartu verdict paling atas dulu. Detail teknikal dan bukti statistik ada di bawahnya bila Anda ingin memeriksa alasannya."],
  board: ["Papan sinyal", "Semua koin besar diurutkan dari peluang yang paling menjanjikan, lengkap dengan zona masuk, stop, dan target.", "Klik satu koin untuk membuka analisis lengkapnya: verdict, rencana trading, dan bukti."],
  scanner: ["Scanner semua pair", "Memindai banyak pair sekaligus untuk menemukan kondisi yang menarik.", "Gunakan sebagai penyaring awal, lalu buka koin yang menarik untuk analisis lebih dalam."],
  brief: ["Ringkasan AI", "Ringkasan kondisi pasar kripto hari ini dalam beberapa kalimat.", "Cocok untuk gambaran cepat sebelum melihat detail."],
};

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
      {INTRO[tab] && <PageIntro title={INTRO[tab][0]} what={INTRO[tab][1]} read={INTRO[tab][2]} />}
      {tab === "analyst" && <AnalystTab initialCoin={coin} />}
      {tab === "board" && <PlanBoard initialMarket="crypto" lockMarket onSelect={pick} />}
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
