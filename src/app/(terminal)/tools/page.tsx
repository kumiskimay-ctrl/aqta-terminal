"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { PageIntro, Tabs } from "@/components/ui";
import dynamic from "next/dynamic";
import { LazyFallback } from "@/components/LazyFallback";

const Alerts = dynamic(() => import("@/components/tools/Alerts").then((m) => m.Alerts), { loading: LazyFallback });
const Backtest = dynamic(() => import("@/components/tools/Backtest").then((m) => m.Backtest), { loading: LazyFallback });
const Calculators = dynamic(() => import("@/components/tools/Calculators").then((m) => m.Calculators), { loading: LazyFallback });
const Journal = dynamic(() => import("@/components/tools/Journal").then((m) => m.Journal), { loading: LazyFallback });
const Paper = dynamic(() => import("@/components/tools/Paper").then((m) => m.Paper), { loading: LazyFallback });

type Tab = "calc" | "journal" | "alerts" | "backtest" | "paper";
const TABS: [Tab, string][] = [
  ["calc", "Kalkulator"],
  ["paper", "Paper Trading"],
  ["backtest", "Backtest cepat"],
  ["journal", "Jurnal"],
  ["alerts", "Alert harga"],
];

const INTRO: Record<string, [string, string, string]> = {
  calc: ["Kalkulator", "Hitung ukuran posisi, risiko, dan target dari angka Anda sendiri.", "Isi harga masuk, stop loss, dan target. Hasil dihitung langsung di browser."],
  paper: ["Paper Trading", "Latihan trading dengan uang virtual memakai harga pasar sungguhan.", "Tidak ada uang asli. Gunakan untuk menguji kebiasaan sebelum memakai modal."],
  backtest: ["Backtest", "Menguji strategi pada data masa lalu untuk melihat seberapa sering menang dan seberapa dalam turunnya.", "Hasil masa lalu tidak menjamin masa depan. Perhatikan penurunan terdalam, bukan hanya keuntungan."],
  journal: ["Jurnal trading", "Catat transaksi dan alasannya untuk belajar dari pola kebiasaan sendiri.", "Tinjau jurnal berkala: cari kesalahan yang berulang."],
  alerts: ["Alert harga", "Pemberitahuan saat harga mencapai level yang Anda tentukan.", "Alert berjalan selama aplikasi terbuka di browser."],
};

function Inner() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = (TABS.find(([id]) => id === params.get("tab"))?.[0] ?? "calc") as Tab;
  const q = (k: string) => params.get(k) ?? undefined;

  return (
    <div className="flex flex-col gap-3 p-3 sm:p-4">
      <Tabs tabs={TABS} value={tab} onChange={(t) => router.replace(`/tools?tab=${t}`, { scroll: false })} className="self-start max-w-full" />
      {INTRO[tab] && <PageIntro title={INTRO[tab][0]} what={INTRO[tab][1]} read={INTRO[tab][2]} />}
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
