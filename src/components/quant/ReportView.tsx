"use client";

import { DataTable, Kpi, Panel, type Column } from "@/components/ui";
import type { QuantReport, Row } from "@/server/quant/report";
import { Lines, Stat, day, f2, fin, pc, pcPlain, tone } from "./fmt";

const VERDICT = {
  "bukti-kuat": { label: "ADA BUKTI KUAT", cls: "text-up border-up/40 bg-up/5" },
  "bukti-lemah": { label: "BUKTI MASIH LEMAH", cls: "text-tick border-tick/40 bg-tick/5" },
  "tidak-ada-bukti": { label: "BELUM TERBUKTI MENGUNGGULI PASAR", cls: "text-down border-down/40 bg-down/5" },
  "tidak-valid": { label: "TIDAK BISA DINILAI", cls: "text-fg-dim border-line bg-raised/40" },
} as const;

/** Tampilan laporan backtest kuantitatif: setiap angka berasal dari evaluasi out-of-sample (walk-forward). */
export function ReportView({ r }: { r: QuantReport }) {
  const v = VERDICT[r.verdict.level];
  const o = r.oos;
  const rowCols: Column<Row>[] = [
    { key: "id", label: "Parameter", value: (x) => x.id, render: (x) => <span className="font-mono text-[12px]">{x.id}</span> },
    { key: "sh", label: "Sharpe", align: "right", value: (x) => x.sharpe, render: (x) => <span className={`font-mono ${tone(x.sharpe)}`}>{f2(x.sharpe)}</span> },
    { key: "cagr", label: "CAGR", align: "right", value: (x) => x.cagr, render: (x) => <span className="font-mono">{pc(x.cagr)}</span> },
    { key: "mdd", label: "Max DD", align: "right", value: (x) => x.mdd, render: (x) => <span className="font-mono text-down">{pc(x.mdd)}</span> },
    { key: "tr", label: "Trade", align: "right", value: (x) => x.trades, render: (x) => <span className="font-mono">{x.trades}</span>, hideMobile: true },
  ];
  return (
    <div className="flex flex-col gap-3">
      <div className={`rounded-xl border px-4 py-3 ${v.cls}`}>
        <p className="text-[11px] tracking-wide">KESIMPULAN (dari periode uji yang terpisah)</p>
        <p className="text-[20px] font-extrabold">{v.label}</p>
        <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-[12px] text-fg">
          {r.verdict.reasons.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </div>
      {r.warnings.map((w) => (
        <p key={w} className="text-[12px] text-tick">⚠ {w}</p>
      ))}

      {o && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Hasil per tahun" value={pc(o.cagr)} accent={tone(o.cagr)} sub={`Tanpa strategi (beli dan tahan): ${pc(r.buyHold?.cagr)}`} />
            <Kpi label="Penurunan terburuk" value={pc(o.maxDrawdown)} accent="text-down" sub={`Beli dan tahan: ${pc(r.buyHold?.maxDrawdown)}`} />
            <Kpi label="Peluang rugi" value={r.mc ? pc(r.mc.probLoss, 0) : "–"} accent={r.mc && r.mc.probLoss > 0.3 ? "text-down" : ""} sub="Dari simulasi acak ulang" />
            <Kpi label="Jumlah transaksi" value={String(o.trades)} sub={o.trades < 30 ? "Sedikit, hasil kurang meyakinkan" : "Cukup untuk dinilai"} />
          </div>
          <details className="panel px-4 py-3">
          <summary className="cursor-pointer text-[13px] font-semibold">Semua metrik teknis <span className="ml-2 text-[12px] font-normal text-fg-dim">Sharpe, Sortino, VaR, dan lainnya</span></summary>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-6">
            <Kpi label="CAGR OOS" value={pc(o.cagr)} accent={tone(o.cagr)} sub={`B&H ${pc(r.buyHold?.cagr)}`} />
            <Kpi label="Sharpe OOS" value={f2(o.sharpe)} accent={tone(o.sharpe)} sub={`CI95 ${f2(o.sharpeCI[0])} … ${f2(o.sharpeCI[1])}`} />
            <Kpi label="Sortino" value={f2(o.sortino)} sub={`Calmar ${f2(o.calmar)}`} />
            <Kpi label="Max drawdown" value={pc(o.maxDrawdown)} accent="text-down" sub={`B&H ${pc(r.buyHold?.maxDrawdown)}`} />
            <Kpi label="Profit factor" value={o.profitFactor === null ? "∞" : f2(o.profitFactor)} sub={`Recovery ${f2(o.recoveryFactor)}`} />
            <Kpi label="Win rate / Expectancy" value={`${pc(o.winRate, 0)} / ${pc(o.expectancy, 2)}`} sub={`${o.trades} trade`} />
            <Kpi label="VaR 95% / CVaR 95%" value={`${pc(o.var95, 2)} / ${pc(o.cvar95, 2)}`} sub="per bar, historis" />
            <Kpi label="Deflated Sharpe" value={fin(r.dsr.dsr) ? f2(r.dsr.dsr, 2) : "–"} sub={r.dsr.note} />
            {r.pbo ? <Kpi label="PBO (overfitting)" value={pc(r.pbo.pbo, 0)} accent={r.pbo.pbo > 0.5 ? "text-down" : r.pbo.pbo < 0.25 ? "text-up" : "text-tick"} sub={`${r.pbo.candidates} kandidat · ${r.pbo.combos} kombinasi CSCV`} /> : null}
            <Kpi label="Purged K-fold" value={f2(r.cv.meanSharpe)} sub={`${r.cv.k} fold, purge ${r.cv.purge} bar`} />
            <Kpi label="Stabilitas parameter" value={pc(r.wfo.stability, 0)} sub={`${pc(r.sensitivity.fractionPositive, 0)} grid Sharpe>0`} />
            <Kpi label="Eksposur / turnover" value={`${pc(o.exposure, 0)} / ${f2(o.turnoverPerYear, 1)}×`} sub={`biaya ${pc(o.costDrag, 1)}/thn`} />
            <Kpi label="Rentang data" value={`${day(r.span.from)}`} sub={`s/d ${day(r.span.to)} · ${r.span.bars} bar`} />
          </div>
          </details>

          <Panel title="Pertumbuhan modal: strategi vs beli dan tahan" meta={`periode uji ${o.bars} bar · skala log`}>
            <div className="p-4">
              <Lines log series={[{ name: "Strategi (setelah biaya)", values: r.equity.strat, color: "up" }, { name: "Beli dan tahan", values: r.equity.bench, color: "dim", dash: true }]} labels={[day(r.equity.t[0]), day(r.equity.t[r.equity.t.length - 1])]} />
            </div>
          </Panel>

          {r.mc && (
            <Panel title="Simulasi 1.000 kemungkinan hasil" meta={`${r.mc.sims} simulasi · blok ${r.mc.blockLen} · seed ${r.mc.seed}`}>
              <div className="grid gap-3 p-4 lg:grid-cols-2">
                <div>
                  <Lines log series={[{ name: "P95", values: r.mc.fan.p95, color: "up", dash: true }, { name: "Median", values: r.mc.fan.p50, color: "tick" }, { name: "P5", values: r.mc.fan.p5, color: "down", dash: true }]} />
                </div>
                <div className="divide-y divide-line/60">
                  <Stat k="CAGR P5 / Median / P95" v={`${pc(r.mc.cagr.p5, 0)} / ${pc(r.mc.cagr.p50, 0)} / ${pc(r.mc.cagr.p95, 0)}`} />
                  <Stat k="Max DD P5 / Median / P95" v={`${pc(r.mc.maxDrawdown.p5, 0)} / ${pc(r.mc.maxDrawdown.p50, 0)} / ${pc(r.mc.maxDrawdown.p95, 0)}`} />
                  <Stat k="Sharpe P5 / Median / P95" v={`${f2(r.mc.sharpe.p5)} / ${f2(r.mc.sharpe.p50)} / ${f2(r.mc.sharpe.p95)}`} />
                  <Stat k="Peluang rugi (CAGR<0)" v={pc(r.mc.probLoss, 0)} cls={r.mc.probLoss > 0.3 ? "text-down" : ""} />
                  <Stat k="Peluang drawdown > 30% / 50%" v={`${pc(r.mc.probDrawdownOver30, 0)} / ${pc(r.mc.probDrawdownOver50, 0)}`} />
                </div>
              </div>
            </Panel>
          )}
        </>
      )}

      <details className="panel px-4 py-3">
        <summary className="cursor-pointer text-[13px] font-semibold">Detail teknis <span className="ml-2 text-[12px] font-normal text-fg-dim">kestabilan parameter, walk-forward, rezim volatilitas</span></summary>
      <div className="mt-3 grid gap-3 xl:grid-cols-2">
        <Panel title="Sensitivitas parameter (seluruh sampel)" meta={`${pc(r.sensitivity.fractionNearBest, 0)} grid ≥ 50% dari terbaik`}>
          <DataTable rows={r.sensitivity.rows} columns={rowCols} rowKey={(x) => x.id} initialSort={{ key: "sh", dir: -1 }} />
          <p className="border-t border-line/70 px-4 py-2 text-[11px] text-fg-dim">Kinerja in-sample ini hanya untuk melihat kestabilan. Edge yang kokoh terlihat sebagai dataran luas, bukan satu puncak tajam.</p>
        </Panel>
        <Panel title="Ablation (parameter modal, seluruh sampel)">
          <div className="divide-y divide-line/60">
            {r.ablation.map((a) => (
              <div key={a.name} className="flex items-center justify-between gap-3 px-4 py-2 text-[12.5px]">
                <span>{a.name}</span>
                <span className="font-mono">
                  Sharpe {f2(a.sharpe)} <span className={tone(a.dSharpe)}>({a.dSharpe >= 0 ? "+" : ""}{f2(a.dSharpe)})</span> · DD {pc(a.mdd, 0)}
                </span>
              </div>
            ))}
          </div>
          <p className="border-t border-line/70 px-4 py-2 text-[11px] text-fg-dim">Komponen yang dihapus tanpa mengubah Sharpe berarti tidak berkontribusi (jangan dihitung sebagai bukti).</p>
        </Panel>
        <Panel title="Kinerja per rezim volatilitas (OOS)">
          <div className="divide-y divide-line/60">
            {r.regimes.map((g) => (
              <div key={g.regime} className="flex items-center justify-between px-4 py-2 text-[12.5px]">
                <span>{g.regime}</span>
                <span className="font-mono">
                  {g.bars} bar · Sharpe <span className={tone(g.sharpe)}>{f2(g.sharpe)}</span> · rata-rata {pcPlain(g.meanBarPct, 3)}/bar
                </span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="Walk-forward" meta={`${r.wfo.folds.length} fold`}>
          <div className="max-h-64 overflow-auto">
            <table className="w-full text-[12px]">
              <thead className="sticky top-0 bg-panel text-left text-fg-dim">
                <tr><th className="px-3 py-1.5">Uji (indeks bar)</th><th>Parameter</th><th className="text-right">Sharpe IS/bar</th><th className="pr-3 text-right">Sharpe OOS/bar</th></tr>
              </thead>
              <tbody>
                {r.wfo.folds.map((f) => (
                  <tr key={f.testStart} className="border-t border-line/60">
                    <td className="px-3 py-1 font-mono text-fg-dim">{f.testStart}–{f.testEnd}</td>
                    <td className="font-mono">{f.chosen}</td>
                    <td className="text-right font-mono">{f2(f.isSharpe, 3)}</td>
                    <td className={`pr-3 text-right font-mono ${tone(f.oosSharpe)}`}>{f2(f.oosSharpe, 3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-line/70 px-4 py-2 text-[11px] text-fg-dim">{r.wfo.note}</p>
        </Panel>
      </div>

      </details>

      <Panel title="Spesifikasi strategi (dapat ditelusuri)" meta={`${r.spec.family} · ${r.version}`}>
        <div className="grid gap-4 p-4 text-[12px] lg:grid-cols-2">
          <div>
            <p className="mb-1 font-semibold">Formula</p>
            <ul className="list-disc space-y-1 pl-5 font-mono text-[11.5px] text-fg-dim">{r.spec.formula.map((x) => <li key={x}>{x}</li>)}</ul>
            <p className="mt-3 mb-1 font-semibold">Aturan entry / exit</p>
            <ul className="list-disc space-y-1 pl-5 text-fg-dim">{r.spec.rules.map((x) => <li key={x}>{x}</li>)}</ul>
            <p className="mt-3 mb-1 font-semibold">Stop loss</p>
            <p className="text-fg-dim">{r.spec.stop}</p>
          </div>
          <div>
            <p className="mb-1 font-semibold">Biaya & asumsi eksekusi</p>
            <ul className="list-disc space-y-1 pl-5 text-fg-dim">
              <li>Fee {r.costs.feeBps} bps + slippage {r.costs.slipBps} bps per sisi. {r.costs.note}</li>
              <li>{r.audit.execution}</li>
              {r.spec.assumptions.map((x) => <li key={x}>{x}</li>)}
            </ul>
            <p className="mt-3 mb-1 font-semibold">Data (asal-usul)</p>
            <ul className="space-y-0.5 font-mono text-[11px] text-fg-dim">
              {r.data.slice(0, 6).map((d) => (
                <li key={d.source + d.symbol}>{d.symbol} · {d.source} · {day(d.first)} → {day(d.last)} · {d.bars} bar · celah {d.gaps}</li>
              ))}
              {r.data.length > 6 && <li>… dan {r.data.length - 6} seri lain</li>}
            </ul>
            <p className="mt-3 text-[11px] text-fg-dim">Grid {r.audit.grid} kombinasi · seed {r.audit.seed} · {r.audit.ppy} bar/tahun. Hasil dapat direproduksi dengan data yang sama.</p>
          </div>
        </div>
      </Panel>
    </div>
  );
}
