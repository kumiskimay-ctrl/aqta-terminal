"use client";

import { useMemo, useState } from "react";
import type { LiqData } from "@/app/api/derivs/liquidations/route";
import { Kpi, Notice, Panel, Pills, SkeletonRows, freshness, useApi } from "@/components/ui";
import { price, usd } from "@/lib/format";

const ago = (t: number) => {
  const s = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (s < 60) return `${s} dtk`;
  if (s < 3600) return `${Math.floor(s / 60)} mnt`;
  return `${Math.floor(s / 3600)} jam`;
};

/** Feed likuidasi + total long vs short 24 jam per koin. */
export function Liquidations() {
  const { data, error } = useApi<LiqData>("/api/derivs/liquidations", 30_000);
  const [min, setMin] = useState("10000");
  const items = useMemo(() => (data?.items ?? []).filter((i) => i.usd >= Number(min)), [data, min]);
  const total = useMemo(() => {
    const t = data?.totals ?? [];
    return { long: t.reduce((a, b) => a + b.long, 0), short: t.reduce((a, b) => a + b.short, 0) };
  }, [data]);
  const maxBar = Math.max(1, ...(data?.totals ?? []).map((t) => Math.max(t.long, t.short)));

  if (error && !data) return <Notice error>{error}</Notice>;
  if (!data) return <SkeletonRows rows={10} />;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Likuidasi total (sampel OKX)" value={usd(total.long + total.short)} />
        <Kpi label="Long terlikuidasi" value={usd(total.long)} accent="text-down" />
        <Kpi label="Short terlikuidasi" value={usd(total.short)} accent="text-up" />
        <Kpi label="Dominan" value={total.long > total.short ? "Long dihajar" : "Short dihajar"} sub="Sampel 100 likuidasi terakhir per koin" />
      </div>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Panel title="Long vs short terlikuidasi per koin" meta={freshness(data, error)}>
          <ul className="space-y-2 px-4 py-3">
            {data.totals
              .filter((t) => t.long + t.short >= 20_000)
              .sort((a, b) => b.long + b.short - (a.long + a.short))
              .map((t) => (
                <li key={t.coin} className="grid grid-cols-[3.5rem_1fr_1fr] items-center gap-2 text-[12px]">
                  <span className="font-mono font-semibold">{t.coin}</span>
                  <div className="flex items-center justify-end gap-2">
                    <span className="font-mono text-fg-dim">{usd(t.long)}</span>
                    <div className="h-3 rounded-l bg-down/80" style={{ width: `${(t.long / maxBar) * 100}%` }} />
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-3 rounded-r bg-up/80" style={{ width: `${(t.short / maxBar) * 100}%` }} />
                    <span className="font-mono text-fg-dim">{usd(t.short)}</span>
                  </div>
                </li>
              ))}
          </ul>
          <p className="border-t border-line/50 px-4 py-2 text-[11px] text-fg-faint">Merah = posisi long dilikuidasi (dipaksa jual). Hijau = posisi short dilikuidasi (dipaksa beli). Koin dengan total di bawah $20K dan likuidasi kecil disembunyikan.</p>
        </Panel>
        <Panel
          title="Feed likuidasi"
          meta={
            <Pills
              options={[
                ["10000", "> $10K"],
                ["50000", "> $50K"],
                ["100000", "> $100K"],
                ["1000000", "> $1M"],
              ]}
              value={min}
              onChange={setMin}
            />
          }
          className="max-h-[70dvh]"
        >
          <ul className="min-h-0 flex-1 divide-y divide-line/50 overflow-y-auto">
            {items.slice(0, 150).map((i, k) => (
              <li key={k} className="flex items-center gap-3 px-4 py-2">
                <span className={`h-2 w-2 shrink-0 rounded-full ${i.side === "long" ? "bg-down" : "bg-up"}`} />
                <span className="w-14 font-mono font-semibold">{i.coin}</span>
                <span className={`chip ${i.side === "long" ? "text-down" : "text-up"}`}>{i.side === "long" ? "Long" : "Short"} likuidasi</span>
                <span className="ml-auto font-mono">{usd(i.usd)}</span>
                <span className="hidden w-24 text-right font-mono text-fg-dim sm:block">@ ${price(i.price)}</span>
                <span className="w-14 text-right text-[11px] text-fg-faint">{ago(i.t)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
