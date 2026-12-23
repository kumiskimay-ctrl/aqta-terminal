"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { FundingBoard } from "@/components/derivs/FundingBoard";
import { LiqHeatmap } from "@/components/derivs/LiqHeatmap";
import { Liquidations } from "@/components/derivs/Liquidations";
import { Options } from "@/components/derivs/Options";
import { Overview } from "@/components/derivs/Overview";
import { Grid3x3 } from "lucide-react";
import type { ReactNode } from "react";
import { PageIntro, Tabs } from "@/components/ui";
import { useTerminal } from "@/lib/store";

type Tab = "overview" | "heatmap" | "funding" | "liq" | "options";
const TABS: [Tab, ReactNode][] = [
  ["overview", "Ringkasan koin"],
  ["heatmap", <><Grid3x3 className="size-3.5 opacity-80" aria-hidden />Heatmap likuidasi</>],
  ["funding", "Funding & OI lintas bursa"],
  ["liq", "Likuidasi"],
  ["options", "Opsi (Deribit)"],
];

const INTRO: Record<string, [string, string, string]> = {
  overview: ["Ringkasan derivatif koin", "Posisi pelaku futures dan opsi untuk satu koin: funding, open interest, dan likuidasi.", "Funding sangat positif berarti pembeli long ramai dan rawan koreksi; negatif sebaliknya."],
  heatmap: ["Heatmap likuidasi", "Area harga tempat banyak posisi akan terlikuidasi, sering jadi magnet harga.", "Warna terang menandakan likuidasi menumpuk di level harga itu."],
  funding: ["Funding dan OI lintas bursa", "Perbandingan funding dan open interest antar bursa.", "Perbedaan besar antar bursa bisa menandakan kepadatan posisi di satu sisi."],
  liq: ["Likuidasi", "Likuidasi paksa long dan short terbaru.", "Lonjakan likuidasi satu sisi sering menandai pembersihan posisi berlebih."],
  options: ["Opsi (Deribit)", "Pasar opsi: ekspektasi volatilitas dan posisi put/call.", "Put lebih ramai dari call menandakan lindung nilai atau kekhawatiran."],
};

function Inner() {
  const { asset, run } = useTerminal();
  const params = useSearchParams();
  const router = useRouter();
  const tab = (TABS.find(([id]) => id === params.get("tab"))?.[0] ?? "overview") as Tab;
  const coin = asset.cls === "crypto" ? asset.base.replace(/USDT$/, "") : "BTC";
  const [draft, setDraft] = useState("");

  return (
    <div className="flex flex-col gap-3 p-3 sm:p-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <Tabs tabs={TABS} value={tab} onChange={(t) => router.replace(`/derivs?tab=${t}`, { scroll: false })} className="self-start max-w-full" />
      {INTRO[tab] && <PageIntro title={INTRO[tab][0]} what={INTRO[tab][1]} read={INTRO[tab][2]} />}
        {tab === "overview" && (
          <form
            className="flex items-center gap-2 md:ml-auto"
            onSubmit={(e) => {
              e.preventDefault();
              if (draft.trim()) run({ type: "setTicker", symbol: draft.trim() });
              setDraft("");
            }}
          >
            <span className="text-[12px] text-fg-dim">Koin:</span>
            <span className="chip font-mono text-tick">{coin}</span>
            <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Ganti (SOL, PEPE…)" className="input h-8 w-40" />
          </form>
        )}
      </div>
      {tab === "overview" && <Overview coin={coin} />}
      {tab === "funding" && (
        <FundingBoard
          onPick={(c) => {
            run({ type: "setTicker", symbol: c });
            router.replace("/derivs?tab=overview", { scroll: false });
          }}
        />
      )}
      {tab === "heatmap" && <LiqHeatmap initialCoin={coin} />}
      {tab === "liq" && <Liquidations />}
      {tab === "options" && <Options />}
    </div>
  );
}

/** Derivatif ala CoinGlass: OI & funding lintas bursa, long/short, taker, likuidasi, opsi. */
export default function DerivsPage() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
