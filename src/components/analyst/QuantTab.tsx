"use client";

import { useEffect, useState } from "react";
import type { quantReport } from "@/server/quant";

type Report = Awaited<ReturnType<typeof quantReport>>;
const f = (x: number | null | undefined, d = 2) => (x == null ? "–" : x.toFixed(d));
const P = (x: number) => `${(x * 100).toFixed(1)}%`;

export function QuantTab({ coin }: { coin: string }) {
  const [data, setData] = useState<Report | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const ac = new AbortController();
    setData(null); setError("");
    fetch(`/api/analyst/quant?coin=${encodeURIComponent(coin)}`, { signal: ac.signal })
      .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error ?? "Gagal memuat"); setData(j); })
      .catch((e: Error) => { if (e.name !== "AbortError") setError(e.message); });
    return () => ac.abort();
  }, [coin]);
  if (error) return <p className="p-3 text-sm">{error}</p>;
  if (!data) return <p className="p-3 text-sm text-fg-faint">Menjalankan validasi walk-forward {coin}…</p>;
  const s = data.sameSide ?? data.stats, l = data.levels;
  const rows: [string, string][] = s ? [
    ["Sampel trade", String(s.n)], ["Win rate (CI 95%)", `${P(s.winRate)} (${P(s.winRateCI[0])}–${P(s.winRateCI[1])})`],
    ["Ekspektansi (CI 95%)", `${f(s.expectancyR)}R (${f(s.expectancyCI[0])} – ${f(s.expectancyCI[1])})`],
    ["Rata-rata menang / kalah", `${f(s.avgWinR)}R / ${f(s.avgLossR)}R`], ["Profit factor", f(s.profitFactor)],
    ["Sharpe / Sortino", `${f(s.sharpe)} / ${f(s.sortino)}`], ["Max DD / Monte Carlo 95%", `${P(s.maxDD)} / ${P(s.mcDD95)}`], ["Calmar", f(s.calmar)],
    ["Brier (acuan 0,25) / Log loss", `${f(s.brier, 3)} / ${f(s.logLoss, 3)}`],
  ] : [];
  return (
    <div className="flex flex-col gap-3 text-sm">
      <h2 className="text-lg font-semibold">{data.coin}: {data.decision} · skor {f(data.score)}</h2>
      <p className="text-fg-faint">Probabilitas historis: {data.probability == null ? "belum cukup sampel" : P(data.probability)} · Reliabilitas data: {P(data.dataReliability)} · {data.source}, 4h</p>
      {l && <p>Entry {l.entry.toPrecision(6)} · SL {l.sl.toPrecision(6)} · TP1–3 {l.tp.map((x) => x.toPrecision(6)).join(" / ")} · R:R 1/2/3 · nilai posisi {f(l.sizePctEquityAtRisk1, 0)}% ekuitas untuk risiko 1%</p>}
      {data.sections.map(([title, text]) => <section key={title}><h3 className="font-semibold">{title}</h3><p>{text}</p></section>)}
      <h3 className="font-semibold">Validasi out-of-sample {data.sameSide ? "(arah sinyal saat ini)" : "(semua trade)"}</h3>
      <div className="overflow-x-auto"><table><tbody>{rows.map(([a, b]) => <tr key={a}><td className="pr-4 text-fg-faint">{a}</td><td>{b}</td></tr>)}</tbody></table></div>
      <p className="text-[11px] text-fg-faint">Backtest memakai TP 2R dan batas tahan 48 jam; TP1 dan TP3 hanya level acuan. Termasuk fee, slippage, dan funding. Survivorship bias tidak dikoreksi.</p>
    </div>
  );
}
