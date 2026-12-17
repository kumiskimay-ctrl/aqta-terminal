"use client";

import { useMemo, useState } from "react";
import type { DerivChartData } from "@/app/api/derivs/chart/route";
import { LwChart, type SeriesSpec } from "@/components/LwChart";
import { Notice, Pills, SkeletonRows, freshness, useApi } from "@/components/ui";
import { pct, price, usd } from "@/lib/format";

const TFS: [string, string][] = [
  ["5m", "5m"],
  ["15m", "15m"],
  ["1H", "1j"],
  ["4H", "4j"],
  ["1D", "1H"],
];

type Ind = "vol" | "oi" | "funding" | "ls" | "delta" | "cvd";
const INDS: { id: Ind; label: string; color: string }[] = [
  { id: "vol", label: "Volume", color: "#9aa7a1" },
  { id: "oi", label: "Open interest", color: "#38d4f5" },
  { id: "funding", label: "Funding", color: "#ffab2e" },
  { id: "ls", label: "Rasio long/short", color: "#a78bfa" },
  { id: "delta", label: "Taker beli−jual", color: "#2fe08a" },
  { id: "cvd", label: "CVD", color: "#ff6a3d" },
];

const TF_SEC: Record<string, number> = { "5m": 300, "15m": 900, "1H": 3600, "4H": 14400, "1D": 86400 };

/** Satukan titik funding ke awal candle supaya tidak menambah titik waktu di luar candle. */
function bucket(points: { time: number; value: number }[], sec: number) {
  const m = new Map<number, number>();
  for (const p of points) {
    const t = Math.floor(p.time / sec) * sec;
    m.set(t, (m.get(t) ?? 0) + p.value);
  }
  return [...m].map(([time, value]) => ({ time, value })).sort((a, b) => a.time - b.time);
}

const UP = "rgba(34,211,154,0.55)";
const DOWN = "rgba(255,79,107,0.55)";

/** Chart derivatif ala CoinGlass: candle + OI, funding, rasio long/short, delta taker & CVD dalam pane bertumpuk. */
export function DerivChart({ coin, height = "h-[78dvh] min-h-[560px]" }: { coin: string; height?: string }) {
  const [tf, setTf] = useState("1H");
  const [on, setOn] = useState<Set<Ind>>(new Set(["vol", "oi", "funding", "delta", "cvd"]));
  const { data, error } = useApi<DerivChartData>(`/api/derivs/chart?coin=${encodeURIComponent(coin)}&tf=${tf}`, 60_000);

  const toggle = (id: Ind) =>
    setOn((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const { series, weights, legend } = useMemo(() => {
    if (!data) return { series: [] as SeriesSpec[], weights: [] as number[], legend: [] as [string, string, string][] };
    const s: SeriesSpec[] = [{ kind: "candles", data: data.candles, title: `${data.coin}` }];
    const w = [4];
    let pane = 0;
    const lg: [string, string, string][] = [];
    if (on.has("vol")) {
      s.push({
        kind: "histogram",
        scale: "vol",
        color: "#9aa7a1",
        data: data.candles.map((c) => ({ time: c.time, value: c.volume, color: c.close >= c.open ? "rgba(34,211,154,0.3)" : "rgba(255,79,107,0.3)" })),
      });
      lg.push(["Volume", usd(data.candles.at(-1)?.volume), "#9aa7a1"]);
    }
    if (on.has("oi") && data.oi.length) {
      pane++;
      w.push(1.4);
      s.push({ kind: "area", data: data.oi, color: "#38d4f5", title: "OI", pane, fill: "rgba(56,212,245,0.25)" });
      const first = data.oi[0].value;
      const last = data.oi.at(-1)!.value;
      lg.push(["Open interest", `${usd(last)} (${pct((last / first - 1) * 100)})`, "#38d4f5"]);
    }
    if (on.has("funding") && data.funding.length) {
      pane++;
      w.push(1);
      const t0 = data.candles[0].time;
      s.push({
        kind: "histogram",
        data: bucket(data.funding.filter((f) => f.time >= t0), TF_SEC[tf] ?? 3600).map((f) => ({ ...f, color: f.value >= 0 ? UP : DOWN })),
        color: "#ffab2e",
        title: "Funding %",
        pane,
      });
      lg.push(["Funding", `${data.funding.at(-1)!.value.toFixed(4)}%`, "#ffab2e"]);
    }
    if (on.has("ls") && data.longShort.length) {
      pane++;
      w.push(1);
      s.push({ kind: "baseline", data: data.longShort, base: 1, title: "L/S", pane });
      lg.push(["Long/short akun", data.longShort.at(-1)!.value.toFixed(2), "#a78bfa"]);
    }
    if (on.has("delta") && data.taker.length) {
      pane++;
      w.push(1.2);
      s.push({
        kind: "histogram",
        data: data.taker.map((t) => ({ time: t.time, value: t.buy - t.sell, color: t.buy >= t.sell ? UP : DOWN })),
        color: "#2fe08a",
        title: "Delta",
        pane,
      });
      const t = data.taker.at(-1)!;
      lg.push(["Taker beli−jual", usd(t.buy - t.sell), t.buy >= t.sell ? "#2fe08a" : "#ff5d73"]);
    }
    if (on.has("cvd") && data.taker.length) {
      pane++;
      w.push(1.2);
      let acc = 0;
      const cvd = data.taker.map((t) => ({ time: t.time, value: (acc += t.buy - t.sell) }));
      s.push({ kind: "line", data: cvd, color: "#ff6a3d", title: "CVD", pane, width: 2 });
      lg.push(["CVD", usd(acc), "#ff6a3d"]);
    }
    return { series: s, weights: w, legend: lg };
  }, [data, on, tf]);

  const last = data?.candles.at(-1);
  const first = data?.candles[0];

  return (
    <div className="panel flex flex-col">
      <div className="flex flex-col gap-2 border-b border-line/70 px-3 py-2 lg:flex-row lg:items-center">
        <div className="flex items-baseline gap-3">
          <span className="font-semibold">{coin.toUpperCase()}-USDT perp</span>
          {last && (
            <>
              <span className="font-mono text-[15px] font-semibold">${price(last.close)}</span>
              {first && <span className={`font-mono text-[12px] ${last.close >= first.open ? "text-up" : "text-down"}`}>{pct((last.close / first.open - 1) * 100)}</span>}
            </>
          )}
          <span className="text-[11px] text-fg-dim">{freshness(data, error)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
          <Pills options={TFS} value={tf} onChange={setTf} />
        </div>
      </div>
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-b border-line/70 px-3 py-2">
        {INDS.map((i) => (
          <button
            key={i.id}
            type="button"
            aria-pressed={on.has(i.id)}
            onClick={() => toggle(i.id)}
            className="flex shrink-0 items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[12px] text-fg-dim transition hover:text-fg aria-pressed:border-transparent aria-pressed:bg-raised aria-pressed:text-fg"
          >
            <span className="h-2 w-2 rounded-full" style={{ background: on.has(i.id) ? i.color : "transparent", border: `1px solid ${i.color}` }} />
            {i.label}
          </button>
        ))}
      </div>
      {legend.length > 0 && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 px-3 pt-2 text-[11.5px]">
          {legend.map(([k, v, c]) => (
            <span key={k} className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />
              <span className="text-fg-dim">{k}</span>
              <span className="font-mono" style={{ color: c }}>
                {v}
              </span>
            </span>
          ))}
        </div>
      )}
      {!data && !error && <SkeletonRows rows={14} />}
      {error && !data && <Notice error>{error}</Notice>}
      {data && <LwChart series={series} paneWeights={weights} className={height} />}
      <p className="border-t border-line/70 px-3 py-1.5 text-[11px] text-fg-dim">
        Data perpetual USDT OKX. Delta = volume taker beli − jual per candle; CVD = jumlah kumulatifnya. Funding per 8 jam.
      </p>
    </div>
  );
}
