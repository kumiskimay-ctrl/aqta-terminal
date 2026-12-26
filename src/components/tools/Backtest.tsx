"use client";

import Link from "next/link";
import { friendlyError } from "@/lib/clientError";
import { useState } from "react";
import { DataTable, Kpi, MiniSpark, Notice, Panel, type Column } from "@/components/ui";
import type { BtResult, BtTrade } from "@/server/analysis";
import { Field, fmt, toneOf } from "./shared";

const STRATS: { id: string; name: string; desc: string; fast: string; slow: string }[] = [
  { id: "ema_cross", name: "EMA Cross", desc: "Beli saat EMA cepat memotong naik EMA lambat, keluar saat berbalik.", fast: "20", slow: "50" },
  { id: "rsi_revert", name: "RSI Mean Reversion", desc: "Beli saat RSI < 30, keluar saat RSI > 50 (short kebalikannya bila diaktifkan).", fast: "14", slow: "50" },
  { id: "breakout", name: "Breakout Donchian", desc: "Beli saat close menembus high N candle terakhir; keluar saat menembus low N candle.", fast: "20", slow: "50" },
];

/** Backtest pada candle historis nyata. Sinyal di close, eksekusi di open candle berikutnya (tanpa lookahead). */
export function Backtest() {
  const [f, setF] = useState({ coin: "BTC", tf: "1h", strategy: "ema_cross", fast: "20", slow: "50", fee: "0.05", slip: "0.02", atrStop: "0", short: false });
  const [res, setRes] = useState<BtResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const strat = STRATS.find((s) => s.id === f.strategy)!;

  const run = async () => {
    setBusy(true);
    setErr(null);
    try {
      const q = new URLSearchParams({ coin: f.coin.trim().toUpperCase(), tf: f.tf, strategy: f.strategy, fast: f.fast, slow: f.slow, fee: f.fee, slip: f.slip, atrStop: f.atrStop, short: f.short ? "1" : "0" });
      const r = await fetch(`/api/analyst/backtest?${q}`);
      const body = (await r.json()) as BtResult & { error?: string };
      if (!r.ok || body.error) throw new Error(body.error ?? `Gagal (${r.status})`);
      setRes(body);
    } catch (e) {
      setErr(friendlyError(e, "Backtest belum bisa dijalankan. Coba lagi sebentar lagi."));
      setRes(null);
    }
    setBusy(false);
  };

  const cols: Column<BtTrade>[] = [
    { key: "t", label: "Masuk", value: (r) => r.entryT, render: (r) => <span className="text-fg-dim">{new Date(r.entryT * 1000).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" })}</span> },
    { key: "side", label: "Arah", value: (r) => r.side, render: (r) => <span className={r.side === "LONG" ? "text-up" : "text-down"}>{r.side}</span> },
    { key: "en", label: "Entry", align: "right", value: (r) => r.entry, render: (r) => <span className="font-mono">{fmt(r.entry, 6)}</span>, hideMobile: true },
    { key: "ex", label: "Exit", align: "right", value: (r) => r.exit, render: (r) => <span className="font-mono">{fmt(r.exit, 6)}</span>, hideMobile: true },
    { key: "ret", label: "Hasil", align: "right", value: (r) => r.retPct, render: (r) => <span className={`font-mono ${toneOf(r.retPct)}`}>{r.retPct > 0 ? "+" : ""}{r.retPct.toFixed(2)}%</span> },
    { key: "why", label: "Keluar karena", value: (r) => r.reason, render: (r) => <span className="text-[12px] text-fg-dim">{r.reason}</span>, hideMobile: true },
  ];

  return (
    <div className="flex flex-col gap-3">
      <Panel title="Pengaturan backtest">
        <div className="space-y-3 p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            <Field label="Koin" value={f.coin} onChange={(v) => setF({ ...f, coin: v })} />
            <label className="block text-[11.5px] text-fg-dim">
              Timeframe
              <select className="input mt-1 h-9 w-full" value={f.tf} onChange={(e) => setF({ ...f, tf: e.target.value })}>
                {["15m", "1h", "4h", "1d"].map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
            <label className="col-span-2 block text-[11.5px] text-fg-dim">
              Strategi
              <select className="input mt-1 h-9 w-full" value={f.strategy} onChange={(e) => { const s = STRATS.find((x) => x.id === e.target.value)!; setF({ ...f, strategy: s.id, fast: s.fast, slow: s.slow }); }}>
                {STRATS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <Field label={f.strategy === "breakout" ? "Periode N" : f.strategy === "rsi_revert" ? "Periode RSI (tetap 14)" : "EMA cepat"} value={f.fast} onChange={(v) => setF({ ...f, fast: v })} />
            <Field label="EMA lambat" value={f.slow} onChange={(v) => setF({ ...f, slow: v })} />
            <Field label="Fee per sisi" value={f.fee} onChange={(v) => setF({ ...f, fee: v })} suffix="%" />
            <Field label="Slippage" value={f.slip} onChange={(v) => setF({ ...f, slip: v })} suffix="%" />
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <Field label="Stop ATR (0 = tanpa stop)" value={f.atrStop} onChange={(v) => setF({ ...f, atrStop: v })} suffix="×ATR" />
            <label className="flex items-center gap-2 pb-2 text-[12.5px]">
              <input type="checkbox" checked={f.short} onChange={(e) => setF({ ...f, short: e.target.checked })} /> Izinkan short
            </label>
            <button type="button" className="btn btn-primary h-9" onClick={run} disabled={busy}>{busy ? "Menghitung…" : "Jalankan backtest"}</button>
          </div>
          <p className="text-[11.5px] text-fg-dim">{strat.desc}</p>
        </div>
      </Panel>
      <Notice>
        Backtest ini untuk eksplorasi cepat: satu rangkaian data, tanpa data uji terpisah, jadi hasil yang bagus bisa kebetulan. Untuk pembuktian yang lebih ketat (uji walk-forward, koreksi percobaan berulang, dan vonis ada atau tidaknya keunggulan), gunakan{" "}
        <Link href="/quant?tab=lab" className="font-semibold text-tick underline-offset-2 hover:underline">Uji Strategi di Quant Lab</Link>.
      </Notice>
      {err && <Notice error>{err}</Notice>}
      {res && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            <Kpi label="Return strategi" value={`${res.stats.returnPct.toFixed(1)}%`} accent={toneOf(res.stats.returnPct)} />
            <Kpi label="Buy & hold" value={`${res.stats.buyHoldPct.toFixed(1)}%`} accent={toneOf(res.stats.buyHoldPct)} />
            <Kpi label="Win rate" value={`${res.stats.winRate.toFixed(0)}%`} sub={`${res.stats.trades} trade`} />
            <Kpi label="Profit factor" value={res.stats.profitFactor == null ? "∞" : res.stats.profitFactor.toFixed(2)} />
            <Kpi label="Max drawdown" value={`-${res.stats.maxDrawdownPct.toFixed(1)}%`} accent="text-down" />
            <Kpi label="Rata-rata/trade" value={`${res.stats.avgTradePct.toFixed(2)}%`} accent={toneOf(res.stats.avgTradePct)} />
          </div>
          <Panel title={`Kurva ekuitas · ${res.coin} ${res.tf}`} meta={`${res.bars} candle · ${res.source} · ${new Date(res.from * 1000).toLocaleDateString("id-ID")} – ${new Date(res.to * 1000).toLocaleDateString("id-ID")}`}>
            <div className="p-4"><MiniSpark values={res.equity} width={900} height={120} /></div>
          </Panel>
          <Panel title="Trade terakhir (maks. 60)">
            <DataTable rows={[...res.trades].reverse()} columns={cols} rowKey={(r) => `${r.entryT}-${r.side}`} empty="Tidak ada trade pada periode ini." />
          </Panel>
        </>
      )}
      <p className="px-1 text-[11px] leading-relaxed text-fg-faint">
        Hasil masa lalu tidak menjamin hasil ke depan. Backtest ini sederhana: satu posisi, ekuitas penuh tanpa leverage, fee dan slippage dihitung dua sisi, sinyal dieksekusi di open candle berikutnya. Maksimal 1000 candle terakhir; risiko overfitting tetap ada.
      </p>
    </div>
  );
}
