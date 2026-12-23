"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Panel } from "@/components/ui";
import { AiButton } from "./AiResult";
import { SidCard } from "./SidCard";
import { StockChart } from "./StockChart";
import { StockLabPanel } from "./StockLab";
import { CodePicker } from "./useDetail";

const QUICK = ["IHSG", "BBCA", "BBRI", "BMRI", "TLKM", "ASII", "GOTO", "ANTM", "AMMN", "BREN"];

/** Tab Grafik: chart + lab kuantitatif + AI untuk satu saham atau IHSG, tanpa mengetik kecuali mau. */
export function ChartView() {
  const params = useSearchParams();
  const router = useRouter();
  const code = (params.get("kode") ?? "BBCA").toUpperCase();
  const set = (c: string) => router.replace(`/stocks?tab=grafik&kode=${c || "BBCA"}`, { scroll: false });
  const isIndex = code === "IHSG";
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Pilih saham atau indeks" meta="grafik, hitungan kuantitatif, dan AI terisi otomatis">
        <div className="space-y-2 p-4">
          <div className="flex flex-wrap gap-1.5">
            {QUICK.map((q) => <button key={q} onClick={() => set(q)} className={`chip cursor-pointer ${q === code ? "!border-tick !text-tick" : ""}`}>{q}</button>)}
          </div>
          <CodePicker value={code} onChange={set} />
        </div>
      </Panel>
      <StockChart code={code} title={isIndex ? "Grafik IHSG" : `Grafik ${code}`} />
      {isIndex ? (
        <p className="px-1 text-[12.5px] text-fg-dim">Analisis kuantitatif dan AI per emiten tersedia untuk kode saham. Pilih kode saham di atas.</p>
      ) : (
        <>
          <SidCard code={code} />
          <StockLabPanel code={code} />
          <Panel title="Analisis AI" meta="membaca hitungan kuantitatif, lab, fundamental, pemilik, grup, dan arus asing">
            <div className="p-4"><AiButton body={{ kind: "stock", kode: code }} label={`Analisis AI ${code}`} /></div>
          </Panel>
          <button onClick={() => router.push(`/stocks?tab=detail&kode=${code}`)} className="btn self-start">Buka Detail lengkap {code}</button>
          <button onClick={() => router.push(`/stocks?tab=broker&v=inventory&kode=${code}`)} className="btn self-start">Inventory asing {code}</button>
        </>
      )}
    </div>
  );
}
