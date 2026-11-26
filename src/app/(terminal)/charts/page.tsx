"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { DerivChart } from "@/components/derivs/DerivChart";
import { LiqHeatmap } from "@/components/derivs/LiqHeatmap";
import { Supercharts } from "@/components/prochart/Supercharts";
import { advancedConfig } from "@/components/ChartPanel";
import { TvWidget } from "@/components/TvWidget";
import { Pills, Tabs } from "@/components/ui";
import { resolveAsset } from "@/lib/assets";
import { useTerminal } from "@/lib/store";

type Layout = "1" | "2" | "3" | "4";
const LAYOUT_KEY = "aqta:charts:v1";

const GRID: Record<Layout, string> = {
  "1": "grid-cols-1 grid-rows-1",
  "2": "grid-cols-1 grid-rows-2 lg:grid-cols-2 lg:grid-rows-1",
  "3": "grid-cols-1 grid-rows-3 lg:grid-cols-3 lg:grid-rows-1",
  "4": "grid-cols-1 grid-rows-4 lg:grid-cols-2 lg:grid-rows-2",
};

const INTERVALS: [string, string][] = [
  ["1", "1m"],
  ["5", "5m"],
  ["15", "15m"],
  ["60", "1j"],
  ["240", "4j"],
  ["D", "1H"],
  ["W", "1M"],
];

/** Satu sel chart: simbol dan interval sendiri, seluruh indikator & alat gambar TradingView. */
function Cell({ symbol, interval, onSymbol }: { symbol: string; interval: string; onSymbol: (s: string) => void }) {
  const [draft, setDraft] = useState(symbol);
  useEffect(() => setDraft(symbol), [symbol]);
  const tv = resolveAsset(symbol).tv;
  const config = useMemo(() => advancedConfig(tv, interval, { studies: ["STD;Volume"] }), [tv, interval]);
  return (
    <div className="panel flex min-h-[420px] flex-col">
      <form
        className="flex items-center gap-2 border-b border-line/70 px-3 py-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.trim()) onSymbol(draft.trim().toUpperCase());
        }}
      >
        <input value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Simbol" className="input h-7 w-40 font-mono text-[12px] uppercase" />
        <span className="truncate font-mono text-[11px] text-fg-faint">{tv}</span>
      </form>
      <TvWidget script="embed-widget-advanced-chart" config={config} />
    </div>
  );
}

/**
 * Supercharts: hingga 4 chart TradingView penuh berdampingan.
 * Tiap chart punya 100+ indikator, alat gambar, perbandingan simbol, dan rentang waktu.
 */
function TvCharts() {
  const { asset, state } = useTerminal();
  const [layout, setLayout] = useState<Layout>("1");
  const [interval, setInterval] = useState("60");
  const [symbols, setSymbols] = useState<string[]>([asset.symbol, "ETH", "CRYPTOCAP:BTC.D", "BBCA.JK"]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? "null") as { layout: Layout; interval: string; symbols: string[] } | null;
      if (saved) {
        setLayout(saved.layout);
        setInterval(saved.interval);
        setSymbols((s) => [asset.symbol, ...(saved.symbols?.slice(1) ?? s.slice(1))]);
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Chart pertama selalu mengikuti ticker aktif dari command bar atau watchlist.
  useEffect(() => setSymbols((s) => (s[0] === asset.symbol ? s : [asset.symbol, ...s.slice(1)])), [asset.symbol]);

  useEffect(() => {
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify({ layout, interval, symbols }));
    } catch {}
  }, [layout, interval, symbols]);

  const n = Number(layout);
  const quick = [...new Set([...state.pinned, ...state.recents])].slice(0, 12);

  return (
    <div className="flex h-full min-h-[calc(100dvh-14rem)] flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Pills
          options={[
            ["1", "1 chart"],
            ["2", "2 chart"],
            ["3", "3 chart"],
            ["4", "4 chart"],
          ]}
          value={layout}
          onChange={setLayout}
        />
        <Pills options={INTERVALS} value={interval} onChange={setInterval} />
        {quick.length > 0 && (
          <div className="no-scrollbar flex min-w-0 items-center gap-1 overflow-x-auto">
            <span className="shrink-0 text-[11px] text-fg-faint">Cepat:</span>
            {quick.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSymbols((list) => [s, ...list.slice(1)])}
                className={`chip shrink-0 font-mono hover:text-fg ${s === symbols[0] ? "text-tick" : ""}`}
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className={`grid min-h-0 flex-1 gap-3 ${GRID[layout]}`}>
        {symbols.slice(0, n).map((s, i) => (
          <Cell key={i} symbol={s} interval={interval} onSymbol={(next) => setSymbols((list) => list.map((x, k) => (k === i ? next : x)))} />
        ))}
      </div>
      <p className="text-[11px] text-fg-faint">
        Tip: klik ikon <b>fx</b> di chart untuk menambah indikator (RSI, MACD, Bollinger, Ichimoku, VWAP, dll.), alat gambar ada di sisi kiri, dan ikon
        layar penuh di kanan atas. Ketik simbol seperti BTC, ETH, BBCA.JK, BINANCE:SOLUSDT, CRYPTOCAP:TOTAL, atau TVC:DXY.
      </p>
    </div>
  );
}

type Mode = "pro" | "tv" | "derivs" | "heatmap";
const MODES: [Mode, string][] = [
  ["pro", "Supercharts pro"],
  ["tv", "Chart TradingView"],
  ["derivs", "Chart derivatif (OI, funding, CVD)"],
  ["heatmap", "Heatmap likuidasi"],
];

function Inner() {
  const params = useSearchParams();
  const router = useRouter();
  const { asset } = useTerminal();
  const mode = (MODES.find(([id]) => id === params.get("mode"))?.[0] ?? "pro") as Mode;
  const coin = asset.cls === "crypto" ? asset.base.replace(/USDT$/, "") : "BTC";
  const [derivCoin, setDerivCoin] = useState(coin);
  const [draft, setDraft] = useState(coin);
  useEffect(() => {
    setDerivCoin(coin);
    setDraft(coin);
  }, [coin]);
  return (
    <div className="flex flex-col gap-3 p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-3">
        <Tabs tabs={MODES} value={mode} onChange={(m) => router.replace(`/charts?mode=${m}`, { scroll: false })} className="self-start max-w-full" />
        {mode === "derivs" && (
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const c = draft.trim().toUpperCase().replace(/USDT$/, "");
              if (c) setDerivCoin(c);
            }}
          >
            <input value={draft} onChange={(e) => setDraft(e.target.value.toUpperCase())} aria-label="Koin" className="input h-8 w-28 font-mono uppercase" />
            {["BTC", "ETH", "SOL", "XRP", "DOGE", "HYPE"].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setDerivCoin(c);
                  setDraft(c);
                }}
                aria-pressed={derivCoin === c}
                className="rounded-full px-2.5 py-1 font-mono text-[11.5px] text-fg-dim hover:text-fg aria-pressed:bg-raised aria-pressed:text-tick"
              >
                {c}
              </button>
            ))}
          </form>
        )}
      </div>
      {mode === "pro" && <Supercharts initialCoin={coin} />}
      {mode === "tv" && <TvCharts />}
      {mode === "derivs" && <DerivChart key={derivCoin} coin={derivCoin} />}
      {mode === "heatmap" && <LiqHeatmap initialCoin={coin} />}
    </div>
  );
}

/**
 * Supercharts: chart TradingView (hingga 4), chart derivatif bertumpuk ala CoinGlass, dan heatmap likuidasi.
 */
export default function ChartsPage() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
