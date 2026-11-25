"use client";

import { useMemo, useState } from "react";
import type { WhaleData } from "@/app/api/whales/route";
import { DataTable, Notice, Panel, Pills, SkeletonRows, useApi, type Column } from "@/components/ui";
import { price, usd } from "@/lib/format";
import type { WhalePosition } from "@/server/whales";

/** Posisi terbuka akun-akun terbesar Hyperliquid + paparan long vs short per koin. */
export function WhalePositions() {
  const { data, error } = useApi<WhaleData>("/api/whales", 30_000);
  const [side, setSide] = useState<"all" | "long" | "short">("all");
  const [coin, setCoin] = useState("");

  const rows = useMemo(
    () => (data?.positions ?? []).filter((p) => (side === "all" || p.side === side) && (!coin || p.coin.toLowerCase().includes(coin.toLowerCase()))),
    [data, side, coin],
  );
  const exposure = useMemo(() => {
    const m = new Map<string, { coin: string; long: number; short: number; n: number }>();
    for (const p of data?.positions ?? []) {
      const e = m.get(p.coin) ?? { coin: p.coin, long: 0, short: 0, n: 0 };
      e[p.side] += p.usd;
      e.n++;
      m.set(p.coin, e);
    }
    return [...m.values()].sort((a, b) => b.long + b.short - (a.long + a.short)).slice(0, 14);
  }, [data]);
  const maxE = Math.max(1, ...exposure.map((e) => Math.max(e.long, e.short)));

  const columns: Column<WhalePosition>[] = [
    {
      key: "address",
      label: "Whale",
      sticky: true,
      value: (r) => r.address,
      render: (r) => (
        <a href={`https://app.hyperliquid.xyz/explorer/address/${r.address}`} target="_blank" rel="noopener noreferrer" className="font-mono text-[12px] text-wallet hover:underline">
          {r.address.slice(0, 6)}…{r.address.slice(-4)}
        </a>
      ),
    },
    { key: "coin", label: "Koin", value: (r) => r.coin, render: (r) => <span className="font-mono font-semibold">{r.coin}</span> },
    { key: "side", label: "Arah", value: (r) => r.side, render: (r) => <span className={`chip ${r.side === "long" ? "text-up" : "text-down"}`}>{r.side.toUpperCase()}</span> },
    { key: "usd", label: "Nilai posisi", align: "right", value: (r) => r.usd, render: (r) => usd(r.usd) },
    { key: "lev", label: "Leverage", align: "right", value: (r) => r.leverage, render: (r) => (r.leverage ? `${r.leverage}x` : "–") },
    { key: "entry", label: "Entry", align: "right", value: (r) => r.entry, render: (r) => `$${price(r.entry)}` },
    { key: "mark", label: "Mark", align: "right", value: (r) => r.mark, render: (r) => `$${price(r.mark)}` },
    {
      key: "liq",
      label: "Likuidasi",
      align: "right",
      value: (r) => r.liq,
      render: (r) => {
        if (!r.liq || !r.mark) return "–";
        const dist = Math.abs(r.liq / r.mark - 1) * 100;
        return (
          <span className={dist < 5 ? "text-down" : ""}>
            ${price(r.liq)} <span className="text-fg-faint">({dist.toFixed(1)}%)</span>
          </span>
        );
      },
    },
    { key: "pnl", label: "PnL", align: "right", value: (r) => r.pnl, render: (r) => <span className={r.pnl >= 0 ? "text-up" : "text-down"}>{r.pnl >= 0 ? "+" : "−"}{usd(Math.abs(r.pnl))}</span> },
    { key: "roe", label: "ROE", align: "right", value: (r) => r.roe, render: (r) => <span className={(r.roe ?? 0) >= 0 ? "text-up" : "text-down"}>{r.roe?.toFixed(1)}%</span> },
    { key: "acct", label: "Ekuitas akun", align: "right", value: (r) => r.accountValue, render: (r) => usd(r.accountValue) },
  ];

  if (error && !data) return <Notice error>{error}</Notice>;
  if (!data) return <SkeletonRows rows={10} />;

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-[22rem_minmax(0,1fr)]">
      <Panel title="Paparan whale per koin" meta="long vs short">
        {exposure.length === 0 ? (
          <Notice>{data.warming ? "Mengambil posisi whale…" : "Belum ada data posisi."}</Notice>
        ) : (
          <ul className="space-y-3 px-4 py-3">
            {exposure.map((e) => {
              const longPct = (e.long / (e.long + e.short)) * 100;
              return (
                <li key={e.coin}>
                  <div className="flex items-baseline justify-between text-[12px]">
                    <span className="font-mono font-semibold">{e.coin}</span>
                    <span className="text-fg-dim">
                      <span className="text-up">{usd(e.long)}</span> / <span className="text-down">{usd(e.short)}</span>
                    </span>
                  </div>
                  <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-raised" style={{ width: `${Math.max(20, ((e.long + e.short) / (maxE * 2)) * 100)}%` }}>
                    <div className="bg-up" style={{ width: `${longPct}%` }} />
                    <div className="flex-1 bg-down" />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      <Panel title="Posisi terbuka whale Hyperliquid" meta={`${rows.length} posisi dari ${data.whales} akun terbesar`} className="min-h-[60dvh]">
        <div className="flex flex-col gap-2 border-b border-line/70 px-3 py-2.5 md:flex-row md:items-center">
          <Pills
            options={[
              ["all", "Semua"],
              ["long", "Long"],
              ["short", "Short"],
            ]}
            value={side}
            onChange={setSide}
          />
          <input value={coin} onChange={(e) => setCoin(e.target.value)} placeholder="Filter koin…" className="input h-8 md:ml-auto md:w-40" />
        </div>
        <DataTable rows={rows} columns={columns} rowKey={(r) => `${r.address}:${r.coin}`} initialSort={{ key: "usd", dir: -1 }} />
      </Panel>
    </div>
  );
}
