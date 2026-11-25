"use client";

import { useMemo, useState } from "react";
import type { FundingBoard as Board, FundingRow } from "@/app/api/derivs/funding/route";
import { DataTable, Delta, Notice, Panel, Pills, SkeletonRows, freshness, useApi, type Column } from "@/components/ui";
import { price, usd } from "@/lib/format";

function cell(v: number | null | undefined) {
  if (v == null) return <span className="text-fg-faint">–</span>;
  const pct = v * 100;
  const t = Math.min(Math.abs(pct) / 0.05, 1);
  const bg = pct >= 0 ? `rgba(34,211,154,${0.08 + t * 0.45})` : `rgba(255,79,107,${0.08 + t * 0.45})`;
  return (
    <span className="inline-block min-w-[4.8rem] rounded px-1.5 py-0.5 font-mono text-[11.5px]" style={{ background: bg }}>
      {pct >= 0 ? "+" : ""}
      {pct.toFixed(4)}%
    </span>
  );
}

/** Papan funding & OI lintas bursa, sel berwarna seperti heatmap. */
export function FundingBoard({ onPick }: { onPick: (coin: string) => void }) {
  const { data, error } = useApi<Board>("/api/derivs/funding", 60_000);
  const [query, setQuery] = useState("");
  const [screen, setScreen] = useState<"all" | "pos" | "neg">("all");

  const rows = useMemo(
    () =>
      (data?.rows ?? []).filter((r) => {
        if (query && !r.coin.toLowerCase().includes(query.toLowerCase())) return false;
        if (screen === "pos") return (r.fundingAvg ?? 0) > 0.0002;
        if (screen === "neg") return (r.fundingAvg ?? 0) < 0;
        return true;
      }),
    [data, query, screen],
  );

  const venues = (data?.venues ?? []).filter((v) => !data?.failed.includes(v));
  const columns: Column<FundingRow>[] = [
    { key: "coin", label: "Koin", sticky: true, value: (r) => r.coin, render: (r) => <span className="font-mono font-semibold">{r.coin}</span> },
    { key: "price", label: "Harga", align: "right", value: (r) => r.price, render: (r) => `$${price(r.price)}` },
    { key: "ch", label: "24j", align: "right", value: (r) => r.ch24h, render: (r) => <Delta value={r.ch24h} /> },
    { key: "avg", label: "Funding rata²", align: "right", value: (r) => r.fundingAvg, render: (r) => cell(r.fundingAvg) },
    ...venues.map(
      (v): Column<FundingRow> => ({
        key: `f-${v}`,
        label: v,
        align: "right",
        value: (r) => r.venues[v]?.funding ?? null,
        render: (r) => cell(r.venues[v]?.funding),
      }),
    ),
    { key: "oi", label: "OI total", align: "right", value: (r) => r.oiTotal, render: (r) => usd(r.oiTotal) },
    { key: "vol", label: "Volume 24j", align: "right", value: (r) => r.volTotal, render: (r) => usd(r.volTotal) },
  ];

  return (
    <Panel
      title="Funding rate & open interest lintas bursa"
      meta={`${rows.length} koin · ${freshness(data, error)}${data?.failed.length ? ` · tidak terjangkau: ${data.failed.join(", ")}` : ""}`}
      className="min-h-[70dvh] flex-1"
    >
      <div className="flex flex-col gap-2 border-b border-line/70 px-3 py-2.5 md:flex-row md:items-center">
        <Pills
          options={[
            ["all", "Semua"],
            ["pos", "Funding tinggi (long ramai)"],
            ["neg", "Funding negatif (short ramai)"],
          ]}
          value={screen}
          onChange={setScreen}
        />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari koin…" className="input h-8 md:ml-auto md:w-48" />
      </div>
      {error && !data ? <Notice error>{error}</Notice> : !data ? <SkeletonRows rows={12} /> : <DataTable rows={rows} columns={columns} rowKey={(r) => r.coin} onSelect={(r) => onPick(r.coin)} />}
    </Panel>
  );
}
