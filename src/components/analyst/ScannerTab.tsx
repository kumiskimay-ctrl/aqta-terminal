"use client";

import { Notice, Panel, DataTable, Delta, freshness, useApi, type Column } from "@/components/ui";
import { price, usd } from "@/lib/format";
import type { Opportunity, ScanData, ScanRow } from "@/server/scanner";

/** Scanner semua pair lintas bursa: peringkat peluang + tabel pasar. Klik baris untuk menganalisis koin. */
export function ScannerTab({ onPick }: { onPick: (coin: string) => void }) {
  const { data, error, loading } = useApi<ScanData>("/api/analyst/scan", 60_000);

  const oppCols: Column<Opportunity>[] = [
    { key: "coin", label: "Koin", value: (r) => r.coin, render: (r) => (
      <span className="font-semibold">{r.coin} <span className={r.bias === "UP" ? "text-up" : r.bias === "DOWN" ? "text-down" : "text-fg-faint"}>{r.bias === "UP" ? "▲" : r.bias === "DOWN" ? "▼" : ""}</span></span>
    ), sticky: true },
    { key: "score", label: "Skor", align: "right", value: (r) => r.score, render: (r) => <span className="font-mono text-tick">{r.score}</span> },
    { key: "price", label: "Harga", align: "right", value: (r) => r.price, render: (r) => <span className="font-mono">{price(r.price)}</span> },
    { key: "ch", label: "24j", align: "right", value: (r) => r.ch24h, render: (r) => <Delta value={r.ch24h} digits={1} /> },
    { key: "spike", label: "Vol ×", align: "right", value: (r) => r.spike, render: (r) => <span className="font-mono">{r.spike.toFixed(1)}</span>, hideMobile: true },
    { key: "fund", label: "Funding", align: "right", value: (r) => r.fundingPct, render: (r) => <span className="font-mono">{r.fundingPct == null ? "–" : r.fundingPct.toFixed(3) + "%"}</span>, hideMobile: true },
    { key: "sig", label: "Sinyal", value: (r) => r.signals.join(" "), render: (r) => <span className="text-[12px] text-fg-dim">{r.signals.join(" · ")}</span> },
  ];
  const mktCols: Column<ScanRow>[] = [
    { key: "coin", label: "Koin", value: (r) => r.coin, render: (r) => <span className="font-semibold">{r.coin}</span>, sticky: true },
    { key: "price", label: "Harga", align: "right", value: (r) => r.price, render: (r) => <span className="font-mono">{price(r.price)}</span> },
    { key: "ch", label: "24j", align: "right", value: (r) => r.ch24h, render: (r) => <Delta value={r.ch24h} digits={1} /> },
    { key: "vol", label: "Volume", align: "right", value: (r) => r.volUsd, render: (r) => <span className="font-mono">{usd(r.volUsd)}</span> },
    { key: "oi", label: "OI", align: "right", value: (r) => r.oiUsd, render: (r) => <span className="font-mono">{usd(r.oiUsd)}</span>, hideMobile: true },
    { key: "fund", label: "Funding/8j", align: "right", value: (r) => r.fundingPct, render: (r) => <span className="font-mono">{r.fundingPct == null ? "–" : r.fundingPct.toFixed(3) + "%"}</span>, hideMobile: true },
    { key: "ven", label: "Bursa", value: (r) => r.venues.length, render: (r) => <span className="text-[11.5px] text-fg-dim">{r.venues.join(", ")}</span>, hideMobile: true },
  ];

  return (
    <div className="flex flex-col gap-3">
      <Panel
        title="Peluang terbaik (real-time)"
        meta={
          <span>
            {data && Object.entries(data.status).map(([k, v]) => (
              <span key={k} className="mr-2" title={v.err}><span className={v.ok ? "text-up" : "text-down"}>●</span> {k}</span>
            ))}
            {freshness(data, error)}{loading ? " · memuat" : ""}
          </span>
        }
      >
        {error && <Notice error>{error}</Notice>}
        {!data && !error && <Notice>Memindai semua pair di Binance, Bybit, OKX, dan Hyperliquid…</Notice>}
        {data && (
          <DataTable
            rows={data.opportunities}
            columns={oppCols}
            rowKey={(r) => r.coin}
            onSelect={(r) => onPick(r.coin)}
            initialSort={{ key: "score", dir: -1 }}
            empty="Belum ada sinyal kuat saat ini."
          />
        )}
        {data && <p className="border-t border-line/70 px-4 py-2 text-[11px] leading-relaxed text-fg-dim">{data.limitations.join(" ")}</p>}
      </Panel>
      <Panel title="Semua pair (80 volume terbesar)" meta={data ? `${data.pairsScanned} pair dipindai` : ""}>
        {data && <DataTable rows={data.markets} columns={mktCols} rowKey={(r) => r.coin} onSelect={(r) => onPick(r.coin)} initialSort={{ key: "vol", dir: -1 }} />}
      </Panel>
    </div>
  );
}
