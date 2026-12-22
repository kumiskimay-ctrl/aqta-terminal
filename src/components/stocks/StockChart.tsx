"use client";

import { useEffect, useMemo, useState } from "react";
import { LwChart, type SeriesSpec } from "@/components/LwChart";
import { bollinger, ema, macd, rsi, sma, type Num } from "@/components/prochart/indicators";
import { Notice, Panel } from "@/components/ui";

interface Bar { time: number; open: number; high: number; low: number; close: number; volume: number }
type Tf = "15m" | "1H" | "1D" | "1W";
const TFS: [Tf, string][] = [["15m", "15 mnt"], ["1H", "1 jam"], ["1D", "Harian"], ["1W", "Mingguan"]];
type Ind = "sma20" | "sma50" | "sma200" | "ema21" | "bb" | "vol" | "rsi" | "macd";
const INDS: [Ind, string][] = [["sma20", "SMA20"], ["sma50", "SMA50"], ["sma200", "SMA200"], ["ema21", "EMA21"], ["bb", "Bollinger"], ["vol", "Volume"], ["rsi", "RSI"], ["macd", "MACD"]];
const UP = "#2fe08a";
const DOWN = "#ff4f6b";

const pts = (bars: Bar[], v: Num[]) => bars.flatMap((b, i) => (v[i] == null ? [] : [{ time: b.time, value: v[i] as number }]));

/** Grafik interaktif saham/IHSG: candlestick + indikator, tanpa pindah ke tab crypto. */
export function StockChart({ code, title }: { code: string; title?: string }) {
  const [tf, setTf] = useState<Tf>("1D");
  const [on, setOn] = useState<Set<Ind>>(new Set(["sma50", "sma200", "vol"]));
  const [line, setLine] = useState(false);
  const [log, setLog] = useState(false);
  const [bars, setBars] = useState<Bar[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [at, setAt] = useState<number | null>(null);

  useEffect(() => {
    if (!code) return;
    let alive = true;
    setBars(null);
    setErr(null);
    fetch(`/api/stocks/chart?code=${code}&tf=${tf}`)
      .then(async (r) => {
        if (r.status === 401) { window.location.href = "/login"; return; }
        const b = await r.json();
        if (!alive) return;
        if (!r.ok || b.error) setErr(b.error ?? `Permintaan gagal (${r.status})`);
        else { setBars(b.bars); setAt(b.at); }
      })
      .catch(() => alive && setErr("Tidak bisa menghubungi server."));
    return () => { alive = false; };
  }, [code, tf]);

  const toggle = (k: Ind) => setOn((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });

  const { series, weights } = useMemo(() => {
    if (!bars) return { series: [] as SeriesSpec[], weights: [1] };
    const c = bars.map((b) => b.close);
    const s: SeriesSpec[] = [];
    if (line) s.push({ kind: "area", data: bars.map((b) => ({ time: b.time, value: b.close })), color: "#4cc9f0", title: code });
    else s.push({ kind: "candles", data: bars, title: code });
    const add = (k: Ind, v: Num[], color: string, title: string) => on.has(k) && s.push({ kind: "line", data: pts(bars, v), color, width: 1, title });
    add("sma20", sma(c, 20), "#f5c451", "SMA20");
    add("sma50", sma(c, 50), "#c792ea", "SMA50");
    add("sma200", sma(c, 200), "#ff9f43", "SMA200");
    add("ema21", ema(c, 21), "#4cc9f0", "EMA21");
    if (on.has("bb")) {
      const b = bollinger(c, 20, 2);
      s.push({ kind: "line", data: pts(bars, b.up), color: "#7f8c8d", width: 1, dashed: true }, { kind: "line", data: pts(bars, b.lo), color: "#7f8c8d", width: 1, dashed: true });
    }
    if (on.has("vol")) s.push({ kind: "histogram", data: bars.map((b) => ({ time: b.time, value: b.volume, color: b.close >= b.open ? "rgba(47,224,138,0.35)" : "rgba(255,79,107,0.35)" })), color: UP, scale: "vol" });
    const w = [4];
    if (on.has("rsi")) {
      const pane = w.length;
      w.push(1);
      const r = rsi(c, 14);
      s.push({ kind: "line", data: pts(bars, r), color: "#4cc9f0", width: 1, title: "RSI14", pane });
      s.push({ kind: "line", data: bars.map((b) => ({ time: b.time, value: 70 })), color: "rgba(255,79,107,0.5)", width: 1, dashed: true, pane });
      s.push({ kind: "line", data: bars.map((b) => ({ time: b.time, value: 30 })), color: "rgba(47,224,138,0.5)", width: 1, dashed: true, pane });
    }
    if (on.has("macd")) {
      const pane = w.length;
      w.push(1);
      const m = macd(c);
      s.push({ kind: "histogram", data: bars.flatMap((b, i) => (m.hist[i] == null ? [] : [{ time: b.time, value: m.hist[i] as number, color: (m.hist[i] as number) >= 0 ? UP : DOWN }])), color: UP, pane, scale: "right" });
      s.push({ kind: "line", data: pts(bars, m.line), color: "#4cc9f0", width: 1, title: "MACD", pane });
      s.push({ kind: "line", data: pts(bars, m.signal), color: "#f5c451", width: 1, pane });
    }
    return { series: s, weights: w };
  }, [bars, on, line, code]);

  const last = bars?.[bars.length - 1];
  const prev = bars?.[bars.length - 2];
  const chg = last && prev ? (last.close / prev.close - 1) * 100 : null;
  const chip = (active: boolean) => `chip cursor-pointer ${active ? "!border-tick !text-tick" : ""}`;

  return (
    <Panel title={title ?? `Grafik ${code}`} meta={at ? `Yahoo Finance (tidak resmi) · ${tf === "1D" || tf === "1W" ? "harian/mingguan" : "intraday tertunda"} · ${new Date(at).toLocaleTimeString("id-ID")}` : "memuat"}>
      <div className="flex flex-wrap items-center gap-1.5 border-b border-line/60 px-4 py-2">
        {TFS.map(([id, label]) => <button key={id} onClick={() => setTf(id)} className={chip(tf === id)}>{label}</button>)}
        <span className="mx-1 h-4 w-px bg-line" />
        <button onClick={() => setLine(false)} className={chip(!line)}>Candle</button>
        <button onClick={() => setLine(true)} className={chip(line)}>Garis</button>
        <button onClick={() => setLog((x) => !x)} className={chip(log)}>Log</button>
        <span className="mx-1 h-4 w-px bg-line" />
        {INDS.map(([id, label]) => <button key={id} onClick={() => toggle(id)} className={chip(on.has(id))}>{label}</button>)}
        {last && <span className="ml-auto font-mono text-[12.5px]">{last.close.toLocaleString("id-ID")} <span className={chg != null && chg >= 0 ? "text-up" : "text-down"}>{chg == null ? "" : `${chg >= 0 ? "+" : ""}${chg.toFixed(2)}%`}</span></span>}
      </div>
      {err ? <Notice error>{err}</Notice> : !bars ? <Notice>Memuat grafik {code}...</Notice> : (
        <LwChart series={series} log={log} paneWeights={weights} className={weights.length > 1 ? "h-[560px]" : "h-[440px]"} />
      )}
      <p className="border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">Jam pada sumbu intraday ditampilkan dalam UTC (WIB = UTC+7). Indikator dihitung di browser dari data candle di atas.</p>
    </Panel>
  );
}
