"use client";

import { useEffect, useState } from "react";
import { Notice, Panel } from "@/components/ui";
import type { QuantReport, StrategyId } from "@/server/quant/report";
import { ReportView } from "./ReportView";

const NAMES: Record<StrategyId, string> = {
  tsmom: "Time-Series Momentum (vol-targeted)",
  xsmom: "Cross-Sectional Momentum (market-neutral)",
  rotation: "Momentum Rotation (RS vs BTC)",
  pairs: "Statistical Arbitrage — Pairs",
  carry: "Funding Carry — Delta-Neutral",
  cvd: "Order Flow — Taker Imbalance",
};

/** Menjalankan backtest walk-forward penuh untuk satu strategi dan menampilkan laporan. */
export function LabTab({ allowed, initial, coin, coinB, autorun = false }: { allowed: StrategyId[]; initial?: StrategyId; coin: string; coinB?: string; autorun?: boolean }) {
  const [strategy, setStrategy] = useState<StrategyId>(initial ?? allowed[0]);
  const [a, setA] = useState(coin);
  const [b, setB] = useState(coinB ?? "ETH");
  const [fee, setFee] = useState("5");
  const [slip, setSlip] = useState("2");
  const [rep, setRep] = useState<QuantReport | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => setA(coin), [coin]);
  useEffect(() => { if (coinB) setB(coinB); }, [coinB]);

  const run = async (override?: Partial<{ strategy: StrategyId; a: string; b: string }>) => {
    setBusy(true);
    setErr(null);
    const st = override?.strategy ?? strategy;
    const A = override?.a ?? a;
    const B = override?.b ?? b;
    try {
      const q = new URLSearchParams({ strategy: st, coin: A.trim(), coinB: B.trim(), fee, slip });
      const r = await fetch(`/api/quant/report?${q}`);
      const body = await r.json();
      if (!r.ok || body.error) throw new Error(body.error ?? `Gagal (${r.status})`);
      setRep(body);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Backtest gagal");
      setRep(null);
    }
    setBusy(false);
  };
  useEffect(() => { if (autorun) void run(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [coin, coinB]);

  const multi = strategy === "xsmom" || strategy === "rotation";
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Backtest kuantitatif walk-forward" meta="Out-of-sample · purged · Monte Carlo · DSR">
        <div className="flex flex-wrap items-end gap-3 p-4">
          {allowed.length > 1 && (
            <label className="block text-[11.5px] text-fg-dim">
              Strategi
              <select className="input mt-1 h-9 w-72 max-w-full" value={strategy} onChange={(e) => setStrategy(e.target.value as StrategyId)}>
                {allowed.map((s) => <option key={s} value={s}>{NAMES[s]}</option>)}
              </select>
            </label>
          )}
          {!multi && (
            <label className="block text-[11.5px] text-fg-dim">
              {strategy === "pairs" ? "Aset Y" : "Koin"}
              <input className="input mt-1 h-9 w-28" value={a} onChange={(e) => setA(e.target.value.toUpperCase())} />
            </label>
          )}
          {strategy === "pairs" && (
            <label className="block text-[11.5px] text-fg-dim">
              Aset X
              <input className="input mt-1 h-9 w-28" value={b} onChange={(e) => setB(e.target.value.toUpperCase())} />
            </label>
          )}
          <label className="block text-[11.5px] text-fg-dim">Fee/sisi (bps)<input className="input mt-1 h-9 w-24" value={fee} onChange={(e) => setFee(e.target.value)} /></label>
          <label className="block text-[11.5px] text-fg-dim">Slippage (bps)<input className="input mt-1 h-9 w-24" value={slip} onChange={(e) => setSlip(e.target.value)} /></label>
          <button className="btn btn-primary h-9" onClick={() => run()} disabled={busy}>{busy ? "Menghitung… (10–40 detik)" : "Jalankan backtest"}</button>
        </div>
        <p className="border-t border-line/70 px-4 py-2 text-[11px] text-fg-dim">
          Seluruh histori nyata Binance (spot sejak 2017, futures sejak kontrak tersedia). Parameter dipilih HANYA pada data latih; angka utama selalu dari periode uji di luar sampel. {multi ? "Universe: ±26 perpetual dengan volume terbesar saat ini (survivorship bias berlaku)." : ""}
        </p>
      </Panel>
      {err && <Notice error>{err}</Notice>}
      {busy && !rep && <Notice>Memuat histori lengkap lalu menjalankan walk-forward, purged K-fold, Monte Carlo…</Notice>}
      {rep && <ReportView r={rep} />}
    </div>
  );
}
