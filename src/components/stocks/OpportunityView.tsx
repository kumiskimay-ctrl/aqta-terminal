"use client";

import { useMemo, useState } from "react";
import { Panel, Pills } from "@/components/ui";
import { opportunities } from "@/lib/stocks/market";
import { AiButton } from "./AiResult";
import { DISCLAIMER, Gate, SourceBar, useIdx } from "./shared";

type Tag = "Semua" | "Value" | "Momentum" | "Dividen" | "Rebound";

/** Opportunity Finder: skor transparan dari kolom screener. Setiap skor disertai alasan dan risiko. */
export function OpportunityView() {
  const { data, error } = useIdx();
  const [tag, setTag] = useState<Tag>("Semua");
  const [liq, setLiq] = useState<"2" | "10" | "50">("2");
  const list = useMemo(() => {
    if (!data) return [];
    const all = opportunities(data.rows, { minValue: Number(liq) * 1e9, minMcap: 1e12 });
    return (tag === "Semua" ? all : all.filter((o) => o.tags.includes(tag))).slice(0, 40);
  }, [data, tag, liq]);
  return (
    <Gate data={data} error={error}>
      <div className="flex flex-col gap-3">
        <SourceBar data={data} error={error} />
        <AiButton body={{ kind: "opportunity" }} label="Jelaskan kandidat dengan AI" />
        <div className="flex flex-wrap items-center gap-3">
          <Pills<Tag> value={tag} onChange={setTag} options={(["Semua", "Value", "Momentum", "Dividen", "Rebound"] as Tag[]).map((t) => [t, t] as [Tag, string])} />
          <Pills<"2" | "10" | "50"> value={liq} onChange={setLiq} options={[["2", "Likuiditas ≥ Rp2M/hari"], ["10", "≥ Rp10M"], ["50", "≥ Rp50M"]]} />
        </div>
        <Panel title="Kandidat" meta={`${list.length} saham`}>
          {list.length === 0 ? (
            <p className="px-4 py-4 text-fg-dim">Tidak ada saham yang memenuhi kriteria saat ini.</p>
          ) : (
            <ul className="divide-y divide-line/70">
              {list.map((o) => (
                <li key={o.code} className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{o.code}</span>
                    <span className="min-w-0 flex-1 truncate text-fg-dim">{o.name}{o.sector ? ` · ${o.sector}` : ""}</span>
                    {o.tags.map((t) => <span key={t} className="chip text-tick">{t}</span>)}
                    <span className="font-mono text-[15px] font-semibold" title="Skor 0-100">{o.score}</span>
                  </div>
                  <ul className="mt-1.5 space-y-0.5 text-[12.5px] text-fg-dim">
                    {o.reasons.map((r) => <li key={r}>+ {r}</li>)}
                    {o.risks.map((r) => <li key={r} className="text-warn">! {r}</li>)}
                  </ul>
                </li>
              ))}
            </ul>
          )}
          <p className="border-t border-line/70 px-4 py-3 text-[12px] text-fg-faint">
            Cara kerja skor: value (PER di bawah median sektor, PBV &lt; 1), momentum (naik 1 dan 3 bulan, atau mulai memantul), dividen ≥ 4%, likuiditas, dan RSI. Hanya saham dengan market cap ≥ Rp1T dan likuiditas sesuai filter. Skor menyaring kandidat untuk diriset, bukan rekomendasi. {DISCLAIMER}
          </p>
        </Panel>
      </div>
    </Gate>
  );
}
