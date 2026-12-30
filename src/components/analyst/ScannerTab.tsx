"use client";

import { Notice, Panel, DataTable, Delta, freshness, useApi, type Column } from "@/components/ui";
import { UnifiedChip, useUnifiedSignals } from "@/components/signal/Unified";
import { unifiedRank } from "@/lib/signal";
import { price, usd } from "@/lib/format";
import type { Opportunity, ScanData, ScanRow } from "@/server/scanner";

const SCORE_CAP = 10;

function BiasBadge({ bias }: { bias: Opportunity["bias"] }) {
  if (bias === "-") return null;
  const up = bias === "UP";
  return (
    <span
      className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${up ? "bg-up/15 text-up" : "bg-down/15 text-down"}`}
      title={up ? "Condong naik" : "Condong turun"}
    >
      {up ? "▲ Naik" : "▼ Turun"}
    </span>
  );
}

/** Skor sebagai batang kecil + angka, supaya peringkat terbaca sekilas. */
function ScoreMeter({ score, bias }: { score: number; bias: Opportunity["bias"] }) {
  const pct = Math.min(100, (score / SCORE_CAP) * 100);
  const color = bias === "DOWN" ? "bg-down" : bias === "UP" ? "bg-up" : "bg-tick";
  return (
    <span className="flex items-center gap-2" title={`Skor ${score}`}>
      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-line-strong/60">
        <span className={`block h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </span>
      <span className="w-4 font-mono text-[13px] font-semibold tabular-nums">{score}</span>
    </span>
  );
}

function ChangePill({ value }: { value: number | null }) {
  if (value == null || !Number.isFinite(value)) return <span className="text-fg-faint">–</span>;
  const up = value >= 0;
  return (
    <span className={`inline-block min-w-[64px] rounded-md px-2 py-0.5 text-center font-mono text-[12.5px] font-medium tabular-nums ${up ? "bg-up/12 text-up" : "bg-down/12 text-down"}`}>
      {up ? "+" : "−"}{Math.abs(value).toFixed(1)}%
    </span>
  );
}

function SpikeChip({ spike }: { spike: number }) {
  const hot = spike >= 3;
  return (
    <span className={`font-mono tabular-nums ${hot ? "font-semibold text-warn" : "text-fg-dim"}`} title="Volume dibanding rata-rata">
      {spike.toFixed(1)}×
    </span>
  );
}

function FundingCell({ pct }: { pct: number | null }) {
  if (pct == null) return <span className="text-fg-faint">–</span>;
  const extreme = Math.abs(pct) >= 0.05;
  return (
    <span className={`font-mono tabular-nums ${extreme ? "font-semibold text-warn" : "text-fg-dim"}`}>
      {pct.toFixed(3)}%
    </span>
  );
}

/** Warna chip mengikuti makna sinyal: hijau = naik, merah = turun, kuning = peringatan, abu = netral. */
function SignalChip({ text }: { text: string }) {
  const t = text.toLowerCase();
  const tone = t.includes("breakout") || t.includes("sweep low")
    ? "bg-up/12 text-up"
    : t.includes("breakdown") || t.includes("sweep high")
      ? "bg-down/12 text-down"
      : t.includes("ekstrem") || t.includes("spike") || t.includes("tidak biasa")
        ? "bg-warn/12 text-warn"
        : "bg-raised text-fg-dim";
  return <span className={`whitespace-nowrap rounded-md px-2 py-0.5 text-[11.5px] ${tone}`}>{text}</span>;
}

/** Scanner semua pair lintas bursa: peringkat peluang + tabel pasar. Klik baris untuk menganalisis koin. */
export function ScannerTab({ onPick }: { onPick: (coin: string) => void }) {
  const { data, error, loading } = useApi<ScanData>("/api/analyst/scan", 60_000);

  const uni = useUnifiedSignals((data?.opportunities ?? []).map((r) => r.coin));
  const oppCols: Column<Opportunity>[] = [
    { key: "coin", label: "Koin", value: (r) => r.coin, render: (r) => (
      <span className="flex items-center gap-2">
        <span className="text-[14px] font-semibold tracking-tight">{r.coin}</span>
        <BiasBadge bias={r.bias} />
      </span>
    ), sticky: true },
    { key: "uni", label: "Verdict terpadu", value: (r) => unifiedRank(uni.map[r.coin]), render: (r) => <UnifiedChip row={uni.map[r.coin]} loading={uni.loading} failed={uni.failed.has(r.coin)} /> },
    { key: "score", label: "Skor", value: (r) => r.score, render: (r) => <ScoreMeter score={r.score} bias={r.bias} /> },
    { key: "price", label: "Harga", align: "right", value: (r) => r.price, render: (r) => <span className="font-mono tabular-nums">{price(r.price)}</span> },
    { key: "ch", label: "24j", align: "right", value: (r) => r.ch24h, render: (r) => <ChangePill value={r.ch24h} /> },
    { key: "spike", label: "Volume", align: "right", value: (r) => r.spike, render: (r) => <SpikeChip spike={r.spike} />, hideMobile: true },
    { key: "fund", label: "Funding", align: "right", value: (r) => r.fundingPct, render: (r) => <FundingCell pct={r.fundingPct} />, hideMobile: true },
    { key: "sig", label: "Sinyal", value: (r) => r.signals.join(" "), render: (r) => (
      <span className="flex flex-wrap gap-1.5">
        {r.signals.map((s) => <SignalChip key={s} text={s} />)}
      </span>
    ) },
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
