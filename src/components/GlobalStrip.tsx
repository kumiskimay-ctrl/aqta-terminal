"use client";

import type { GlobalData } from "@/app/api/global/route";
import { publicSource } from "@/lib/sourceLabel";
import { pct, tone, usd } from "@/lib/format";
import { useApi } from "./ui";

function fngColor(v: number) {
  if (v < 25) return "text-down";
  if (v < 45) return "text-tick-2";
  if (v < 55) return "text-tick";
  if (v < 75) return "text-up";
  return "text-up";
}

/** Pita tipis di bawah header: angka global pasar kripto, bisa digeser di HP. */
export function GlobalStrip() {
  const { data } = useApi<GlobalData>("/api/global", 120_000);
  const items: [string, React.ReactNode][] = [
    [
      "Market cap",
      <>
        {usd(data?.mcap)} <span className={tone(data?.mcapCh24h)}>{pct(data?.mcapCh24h, 1)}</span>
      </>,
    ],
    ["Volume 24j", usd(data?.volume)],
    ["Dominasi BTC", data?.btcDom != null ? `${data.btcDom.toFixed(1)}%` : "–"],
    ["Dominasi ETH", data?.ethDom != null ? `${data.ethDom.toFixed(1)}%` : "–"],
    [
      "Fear & Greed",
      data?.fng ? (
        <span className={fngColor(data.fng.value)} title={`Sumber: ${publicSource(data.fng.source)}`}>
          {data.fng.value} · {data.fng.label}
        </span>
      ) : (
        "–"
      ),
    ],
    ["Fee BTC", data?.btcFee != null ? `${data.btcFee} sat/vB` : "–"],
    ["Gas ETH", data?.ethGwei != null ? `${data.ethGwei < 1 ? data.ethGwei.toFixed(2) : data.ethGwei.toFixed(1)} gwei` : "–"],
    ["Koin aktif", data?.coins != null ? data.coins.toLocaleString("en-US") : "–"],
  ];
  return (
    <div className="no-scrollbar flex h-8 shrink-0 items-center gap-5 overflow-x-auto border-b border-line bg-panel/40 px-4 text-[11.5px] whitespace-nowrap">
      {items.map(([label, value]) => (
        <span key={label} className="flex items-baseline gap-1.5">
          <span className="text-fg-faint">{label}</span>
          <span className="font-mono text-fg">{value}</span>
        </span>
      ))}
    </div>
  );
}
