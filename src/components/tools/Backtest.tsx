"use client";

import Link from "next/link";
import { publicSource } from "@/lib/sourceLabel";
import { friendlyError } from "@/lib/clientError";
import { useState } from "react";
import { MIN_TRADES, smallSample, wilson95 } from "@/lib/btSample";
import { DataTable, Kpi, MiniSpark, Notice, Panel, type Column } from "@/components/ui";
import type { BtResult, BtTrade } from "@/server/analysis";
import { Field, fmt, toneOf } from "./shared";

const RULES = [
  ["Tren", "EMA 20 di atas EMA 50 (beli) atau di bawahnya (short)."],
  ["Pemicu", "Harga penutupan menembus titik tertinggi 20 candle terakhir (short: titik terendah)."],
  ["Filter jenuh", "RSI antara 50 dan 78, supaya tidak membeli saat sudah terlalu panas."],
  ["Keluar", "Harga menembus titik terendah 10 candle, atau tren EMA berbalik, atau kena stop ATR."],
];

/** Backtest pada candle historis nyata. Sinyal di close, eksekusi di open candle berikutnya (tanpa lookahead). */
export function Backtest() {
  const [f, setF] = useState({ coin: "BTC", tf: "1h", strategy: "combo", fast: "20", slow: "50", fee: "0.05", slip: "0.02", atrStop: "3", short: false });
  const [res, setRes] = useState<BtResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="Koin" value={f.coin} onChange={(v) => setF({ ...f, coin: v })} />
            <label className="block text-[11.5px] text-fg-dim">
              Timeframe
              <select className="input mt-1 h-9 w-full" value={f.tf} onChange={(e) => setF({ ...f, tf: e.target.value })}>
                {["15m", "1h", "4h", "1d"].map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
            <Field label="Fee per sisi" value={f.fee} onChange={(v) => setF({ ...f, fee: v })} suffix="%" />
            <Field label="Slippage" value={f.slip} onChange={(v) => setF({ ...f, slip: v })} suffix="%" />
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <Field label="Stop ATR (0 = tanpa stop, bawaan 3)" value={f.atrStop} onChange={(v) => setF({ ...f, atrStop: v })} suffix="×ATR" />
            <label className="flex items-center gap-2 pb-2 text-[12.5px]">
              <input type="checkbox" checked={f.short} onChange={(e) => setF({ ...f, short: e.target.checked })} /> Izinkan short
            </label>
            <button type="button" className="btn btn-primary h-9" onClick={run} disabled={busy}>{busy ? "Menghitung…" : "Jalankan backtest"}</button>
          </div>
          <div className="rounded-xl bg-canvas/50 p-3">
            <div className="text-[13px] font-semibold">Strategi: Tren Terkonfirmasi <span className="font-normal text-fg-dim">(gabungan EMA Cross, Breakout Donchian, dan RSI)</span></div>
            <ul className="mt-2 grid gap-1.5 text-[12.5px] sm:grid-cols-2">
              {RULES.map(([t, d]) => <li key={t}><b className="text-fg">{t}:</b> <span className="text-fg-dim">{d}</span></li>)}
            </ul>
            <p className="mt-2 text-[11.5px] text-fg-faint">Angka aturan ditetapkan dari praktik umum, tidak disetel dari hasil backtest, supaya tidak menyesuaikan diri dengan masa lalu.</p>
          </div>
        </div>
      </Panel>
      <Notice>
        Backtest ini untuk eksplorasi cepat: satu rangkaian data, tanpa data uji terpisah, jadi hasil yang bagus bisa kebetulan. Untuk pembuktian yang lebih ketat (uji walk-forward, koreksi percobaan berulang, dan vonis ada atau tidaknya keunggulan), gunakan{" "}
        <Link href="/quant?tab=lab" className="font-semibold text-tick underline-offset-2 hover:underline">Uji Strategi di Quant Lab</Link>.
      </Notice>
      {err && <Notice error>{err}</Notice>}
      {res && smallSample(res.stats.trades) && <Notice>Hanya {res.stats.trades} trade, kurang dari {MIN_TRADES}. Terlalu sedikit untuk menyimpulkan: win rate dan profit factor di bawah bisa murni kebetulan.</Notice>}
      {res && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            <Kpi label="Return strategi" value={`${res.stats.returnPct.toFixed(1)}%`} accent={toneOf(res.stats.returnPct)} />
            <Kpi label="Buy & hold" value={`${res.stats.buyHoldPct.toFixed(1)}%`} accent={toneOf(res.stats.buyHoldPct)} />
            <Kpi label="Win rate" value={`${res.stats.winRate.toFixed(0)}%`} sub={(() => { const n = res.stats.trades, w = Math.round((res.stats.winRate / 100) * n), ci = wilson95(w, n); return ci ? `${n} trade · rentang 95%: ${(ci[0] * 100).toFixed(0)}–${(ci[1] * 100).toFixed(0)}%` : `${n} trade`; })()} />
            <Kpi label="Profit factor" value={res.stats.profitFactor == null ? "∞" : res.stats.profitFactor.toFixed(2)} />
            <Kpi label="Max drawdown" value={`-${res.stats.maxDrawdownPct.toFixed(1)}%`} accent="text-down" />
            <Kpi label="Rata-rata/trade" value={`${res.stats.avgTradePct.toFixed(2)}%`} accent={toneOf(res.stats.avgTradePct)} />
          </div>
          <Panel title={`Kurva ekuitas · ${res.coin} ${res.tf}`} meta={`${res.bars} candle · ${publicSource(res.source)} · ${new Date(res.from * 1000).toLocaleDateString("id-ID")} – ${new Date(res.to * 1000).toLocaleDateString("id-ID")}`}>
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
