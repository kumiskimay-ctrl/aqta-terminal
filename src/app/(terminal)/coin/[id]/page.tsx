"use client";

import Link from "next/link";
import { use, useMemo, useState } from "react";
import type { CoinDetail, CoinTicker } from "@/app/api/coin/[id]/route";
import type { HistoryData } from "@/app/api/history/route";
import { advancedConfig } from "@/components/ChartPanel";
import { TvWidget } from "@/components/TvWidget";
import { Icon } from "@/components/icons";
import { LwChart, type SeriesSpec } from "@/components/LwChart";
import { CoinIcon, DataTable, Delta, Kpi, Notice, Panel, Pills, SkeletonRows, freshness, useApi, type Column } from "@/components/ui";
import { price, usd } from "@/lib/format";
import { resolveAsset } from "@/lib/assets";
import { useTerminal } from "@/lib/store";

type Range = "1" | "7" | "30" | "90" | "180" | "365";
type Mode = "price" | "mcap" | "tv";

const num = (n: number | null) => (n == null ? "–" : n.toLocaleString("en-US", { maximumFractionDigits: 0 }));
const date = (s: string | null) => (s ? new Date(s).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) : "–");

function PriceChart({ id, symbol }: { id: string; symbol: string }) {
  const tvConfig = useMemo(() => advancedConfig(symbol, "D"), [symbol]);
  const [range, setRange] = useState<Range>("30");
  const [mode, setMode] = useState<Mode>("price");
  const { data, error } = useApi<HistoryData>(mode === "tv" ? null : `/api/history?id=${id}&days=${range}`, 300_000);

  const series = useMemo<SeriesSpec[]>(() => {
    if (!data) return [];
    const toS = (rows: [number, number][]) => {
      // lightweight-charts butuh waktu unik dan menaik.
      const out: { time: number; value: number }[] = [];
      for (const [t, v] of rows) {
        const time = Math.floor(t / 1000);
        if (out.length && out[out.length - 1].time >= time) continue;
        out.push({ time, value: v });
      }
      return out;
    };
    const main = toS(mode === "price" ? data.prices : data.mcaps);
    const up = main.length > 1 && main[main.length - 1].value >= main[0].value;
    return [
      { kind: "area", data: main, color: up ? "#22d39a" : "#ff4f6b", title: mode === "price" ? "Harga" : "Mcap" },
      { kind: "histogram", data: toS(data.volumes), color: "rgba(139,150,168,0.35)", scale: "vol" },
    ];
  }, [data, mode]);

  return (
    <Panel
      title="Chart"
      meta={
        <span className="flex items-center gap-2">
          <Pills
            options={[
              ["price", "Harga"],
              ["mcap", "Market cap"],
              ["tv", "TradingView"],
            ]}
            value={mode}
            onChange={setMode}
          />
        </span>
      }
      className="min-h-[460px]"
    >
      {mode === "tv" ? (
        <div className="flex h-[60dvh] min-h-[420px] flex-col">
          <TvWidget script="embed-widget-advanced-chart" config={tvConfig} />
        </div>
      ) : (
        <>
          <div className="px-3 pt-2">
            <Pills
              options={[
                ["1", "24j"],
                ["7", "7h"],
                ["30", "1b"],
                ["90", "3b"],
                ["180", "6b"],
                ["365", "1t"],
              ]}
              value={range}
              onChange={setRange}
            />
          </div>
          {error && !data ? <Notice error>{error}</Notice> : !data ? <SkeletonRows rows={6} /> : <LwChart series={series} className="h-[420px]" />}
        </>
      )}
    </Panel>
  );
}

function SupplyBar({ circ, total, max }: { circ: number | null; total: number | null; max: number | null }) {
  const cap = max ?? total;
  const share = circ && cap ? Math.min(circ / cap, 1) : null;
  return (
    <div className="px-4 py-3">
      <div className="flex justify-between text-[11.5px] text-fg-dim">
        <span>Supply beredar</span>
        <span>{share != null ? `${(share * 100).toFixed(1)}%` : "–"}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-raised">
        <div className="h-full rounded-full bg-gradient-to-r from-tick to-tick-2" style={{ width: `${(share ?? 0) * 100}%` }} />
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-[12px]">
        <div>
          <dt className="text-fg-dim">Beredar</dt>
          <dd className="font-mono">{num(circ)}</dd>
        </div>
        <div>
          <dt className="text-fg-dim">Total</dt>
          <dd className="font-mono">{num(total)}</dd>
        </div>
        <div>
          <dt className="text-fg-dim">Maks</dt>
          <dd className="font-mono">{max ? num(max) : "∞"}</dd>
        </div>
      </dl>
    </div>
  );
}

export default function CoinPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, error } = useApi<CoinDetail>(`/api/coin/${id}`, 120_000);
  const { state, run } = useTerminal();
  const [more, setMore] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  if (error && !data) return <Notice error>Koin tidak bisa dimuat: {error}</Notice>;
  if (!data) return <SkeletonRows rows={14} />;

  const m = data.m;
  const pinned = state.pinned.includes(data.symbol);
  const range24 =
    m.high24h && m.low24h && m.price ? Math.min(1, Math.max(0, (m.price - m.low24h) / (m.high24h - m.low24h || 1))) : null;

  const tickerCols: Column<CoinTicker>[] = [
    { key: "exchange", label: "Bursa", value: (r) => r.exchange, sticky: true, render: (r) => <span className="font-medium">{r.exchange}</span> },
    { key: "pair", label: "Pair", value: (r) => r.pair, render: (r) => <span className="font-mono text-[12px] text-fg-dim">{r.pair}</span> },
    { key: "price", label: "Harga", align: "right", value: (r) => r.price, render: (r) => `$${price(r.price)}` },
    { key: "volume", label: "Volume 24j", align: "right", value: (r) => r.volume, render: (r) => usd(r.volume) },
    { key: "spread", label: "Spread", align: "right", value: (r) => r.spread, render: (r) => (r.spread != null ? `${r.spread.toFixed(2)}%` : "–") },
    {
      key: "trust",
      label: "Trust",
      value: (r) => r.trust,
      render: (r) => <span className={`inline-block h-2 w-2 rounded-full ${r.trust === "green" ? "bg-up" : r.trust === "yellow" ? "bg-tick" : r.trust === "red" ? "bg-down" : "bg-fg-faint"}`} />,
    },
  ];

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      setTimeout(() => setCopied(null), 1500);
    } catch {}
  };

  return (
    <div className="flex flex-col gap-3 p-3 sm:p-4">
      <div className="panel flex flex-col gap-4 p-4 md:flex-row md:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <CoinIcon src={data.image} symbol={data.symbol} size={48} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-[22px] font-semibold tracking-tight">{data.name}</h1>
              <span className="chip font-mono">{data.symbol}</span>
              {data.rank && <span className="chip">Rank #{data.rank}</span>}
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
              <span className="font-mono text-[28px] font-semibold tracking-tight">${price(m.price)}</span>
              <Delta value={m.ch["24h"]} className="text-[14px]" />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={`btn ${pinned ? "text-tick" : ""}`} onClick={() => run({ type: "togglePin", symbol: data.symbol })}>
            <Icon name="star" size={16} fill={pinned ? "currentColor" : "none"} />
            {pinned ? "Di watchlist" : "Tambah watchlist"}
          </button>
          <Link href="/charts" className="btn" onClick={() => run({ type: "setTicker", symbol: data.symbol })}>
            <Icon name="candles" size={16} />
            Supercharts
          </Link>
          <Link href={`/derivs`} className="btn" onClick={() => run({ type: "setTicker", symbol: data.symbol })}>
            <Icon name="pulse" size={16} />
            Derivatif
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Market cap" value={usd(m.mcap)} sub={<Delta value={m.mcapCh24h} />} />
        <Kpi label="FDV" value={usd(m.fdv)} sub={m.mcap && m.fdv ? `Mcap/FDV ${((m.mcap / m.fdv) * 100).toFixed(0)}%` : undefined} />
        <Kpi label="Volume 24j" value={usd(m.volume)} sub={m.volume && m.mcap ? `Vol/Mcap ${((m.volume / m.mcap) * 100).toFixed(1)}%` : undefined} />
        <Kpi label="TVL" value={usd(m.tvl)} sub={m.tvl && m.mcap ? `Mcap/TVL ${(m.mcap / m.tvl).toFixed(2)}` : "Tidak ada data TVL"} />
        <Kpi label="ATH" value={`$${price(m.ath)}`} sub={<><Delta value={m.athChange} /> · {date(m.athDate)}</>} />
        <Kpi label="ATL" value={`$${price(m.atl)}`} sub={<><Delta value={m.atlChange} /> · {date(m.atlDate)}</>} />
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <PriceChart id={data.id} symbol={resolveAsset(data.symbol).tv} />
        <div className="flex flex-col gap-3">
          <Panel title="Rentang 24 jam">
            <div className="px-4 py-3">
              <div className="relative h-2 rounded-full bg-gradient-to-r from-down via-tick to-up">
                {range24 != null && <span className="absolute -top-1 h-4 w-1.5 -translate-x-1/2 rounded bg-white" style={{ left: `${range24 * 100}%` }} />}
              </div>
              <div className="mt-2 flex justify-between font-mono text-[12px] text-fg-dim">
                <span>${price(m.low24h)}</span>
                <span>${price(m.high24h)}</span>
              </div>
            </div>
          </Panel>
          <Panel title="Supply">
            <SupplyBar circ={m.circulating} total={m.total} max={m.max} />
          </Panel>
          <Panel title="Performa">
            <div className="grid grid-cols-4 gap-y-3 px-4 py-3 text-center">
              {(Object.keys(m.ch) as (keyof typeof m.ch)[]).map((k) => (
                <div key={k}>
                  <p className="text-[11px] text-fg-dim">{k}</p>
                  <Delta value={m.ch[k]} digits={1} className="text-[12px]" />
                </div>
              ))}
            </div>
          </Panel>
          {data.sentimentUp != null && (
            <Panel title="Sentimen komunitas">
              <div className="px-4 py-3">
                <div className="flex h-2 overflow-hidden rounded-full">
                  <div className="bg-up" style={{ width: `${data.sentimentUp}%` }} />
                  <div className="flex-1 bg-down" />
                </div>
                <p className="mt-2 flex justify-between text-[12px]">
                  <span className="text-up">{data.sentimentUp.toFixed(0)}% bullish</span>
                  <span className="text-down">{(100 - data.sentimentUp).toFixed(0)}% bearish</span>
                </p>
                {data.watchers != null && <p className="mt-1 text-[11px] text-fg-faint">{data.watchers.toLocaleString("en-US")} pengguna memantau koin ini</p>}
              </div>
            </Panel>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title="Pasar & bursa" meta={`${data.tickers.length} pasar teratas · ${freshness(data, error)}`} className="max-h-[560px]">
          <DataTable rows={data.tickers} columns={tickerCols} rowKey={(r) => `${r.exchange}-${r.pair}`} onSelect={(r) => r.url && window.open(r.url, "_blank", "noopener")} />
        </Panel>
        <Panel title={`Tentang ${data.name}`}>
          <div className="space-y-4 px-4 py-3">
            <div className="flex flex-wrap gap-1.5">
              {data.categories.map((c) => (
                <span key={c} className="chip">
                  {c}
                </span>
              ))}
            </div>
            {data.description ? (
              <p className={`whitespace-pre-line text-fg-dim ${more ? "" : "line-clamp-6"}`}>{data.description}</p>
            ) : (
              <p className="text-fg-faint">Belum ada deskripsi.</p>
            )}
            {data.description.length > 400 && (
              <button type="button" className="text-tick" onClick={() => setMore((v) => !v)}>
                {more ? "Ringkas" : "Baca selengkapnya"}
              </button>
            )}
            <dl className="grid grid-cols-2 gap-2 text-[12px]">
              {data.genesis && (
                <div>
                  <dt className="text-fg-dim">Genesis</dt>
                  <dd>{date(data.genesis)}</dd>
                </div>
              )}
              {data.hashing && (
                <div>
                  <dt className="text-fg-dim">Algoritma</dt>
                  <dd>{data.hashing}</dd>
                </div>
              )}
            </dl>
            <div className="flex flex-wrap gap-2">
              {data.links.map((l) => (
                <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="btn h-8 text-[12px] font-medium">
                  {l.label}
                  <Icon name="external" size={13} />
                </a>
              ))}
            </div>
            {data.contracts.length > 0 && (
              <div>
                <p className="mb-1.5 text-[11.5px] text-fg-dim">Kontrak</p>
                <ul className="space-y-1.5">
                  {data.contracts.map((c) => (
                    <li key={c.chain} className="flex items-center gap-2 rounded-lg bg-raised/60 px-3 py-2">
                      <span className="w-28 shrink-0 truncate text-[12px] capitalize text-fg-dim">{c.chain.replace(/-/g, " ")}</span>
                      <span className="min-w-0 flex-1 truncate font-mono text-[12px]">{c.address}</span>
                      <button type="button" onClick={() => copy(c.address)} aria-label="Salin" className="text-fg-dim hover:text-fg">
                        {copied === c.address ? <span className="text-[11px] text-up">Disalin</span> : <Icon name="copy" size={15} />}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
