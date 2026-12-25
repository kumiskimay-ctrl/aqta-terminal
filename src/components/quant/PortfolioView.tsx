"use client";

import { Notice, Panel, useApi } from "@/components/ui";
import type { PortfolioIntel } from "@/server/quant/portfolioData";
import { day, f2, pc, tone } from "./fmt";

const LEVEL: Record<string, { t: string; cls: string }> = {
  terbukti: { t: "Gabungan terbukti punya edge (CI95 Sharpe di atas 0)", cls: "border-up/40 bg-up/5" },
  "belum-terbukti": { t: "Belum terbukti: Sharpe positif tetapi CI95 mencakup 0", cls: "border-line bg-panel" },
  "tidak-ada-edge": { t: "Tidak ada edge: gabungan tidak untung di data OOS", cls: "border-down/40 bg-down/5" },
  "data-kurang": { t: "Data belum cukup", cls: "border-line bg-panel" },
};

export function PortfolioTab({ coin }: { coin: string }) {
  const { data, error } = useApi<PortfolioIntel>(`/api/quant/portfolio?coin=${encodeURIComponent(coin)}`, 6 * 3_600_000);
  if (error && !data) return <Notice error>{error}</Notice>;
  if (!data) return <Notice>Menjalankan beberapa strategi dan menggabungkannya (bisa sampai satu menit)...</Notice>;
  const r = data.report;
  const lv = r ? LEVEL[r.verdict.level] : null;
  return (
    <div className="flex flex-col gap-3">
      <div className={`rounded-xl border p-4 ${lv?.cls ?? "border-line bg-panel"}`}>
        <p className="text-[11px] font-medium uppercase tracking-wider text-fg-faint">Portofolio multi-strategi · {data.coin}{r ? ` · ${r.span.bars} hari OOS · ${day(r.span.from)} s/d ${day(r.span.to)}` : ""}</p>
        <p className="mt-1.5 text-[15px] font-semibold leading-snug">{lv?.t ?? "Portofolio belum bisa dibentuk"}</p>
        <ul className="mt-2 space-y-1 text-[12.5px] leading-relaxed text-fg-dim">
          {(r?.verdict.reasons ?? ["Dibutuhkan minimal dua strategi dengan deret out-of-sample yang cukup panjang."]).map((x, i) => <li key={i}>{x}</li>)}
        </ul>
        <p className="mt-2 text-[11.5px] text-fg-faint">Bahan: return out-of-sample (walk-forward, setelah biaya) strategi Quant Lab. Bobot pada hari t hanya memakai return sebelum t. Metode utama (risk parity) ditetapkan sebelum melihat hasil; metode lain hanya pembanding.</p>
      </div>

      <Panel title="Strategi yang digabung" meta={`${data.streams.length} strategi`}>
        <div className="overflow-auto px-4 pb-3">
          <table className="w-full min-w-[30rem] text-left text-[12.5px]">
            <thead className="text-[11px] text-fg-faint"><tr><th className="py-2 pr-3 font-normal">Strategi</th><th className="pr-3 text-right font-normal">Bar OOS</th><th className="pr-3 text-right font-normal">Sharpe OOS</th><th className="text-right font-normal">Vonis strategi</th></tr></thead>
            <tbody>
              {data.streams.map((s) => <tr key={s.id} className="border-t border-line"><td className="py-1.5 pr-3">{s.name}</td><td className="pr-3 text-right font-mono">{s.oosBars}</td><td className={`pr-3 text-right font-mono ${tone(s.sharpe)}`}>{f2(s.sharpe)}</td><td className="text-right text-fg-dim">{s.verdict.replace(/-/g, " ")}</td></tr>)}
              {data.failed.map((f) => <tr key={f.id} className="border-t border-line"><td className="py-1.5 pr-3 text-fg-faint">{f.id}</td><td colSpan={3} className="text-fg-faint">tidak dimuat: {f.reason}</td></tr>)}
            </tbody>
          </table>
        </div>
      </Panel>

      {r && (
        <>
          <Panel title="Metode alokasi" meta={`rebalance ${r.opts.rebalance} hari · jendela ${r.opts.lookback} hari · biaya ${r.opts.costBps} bps`}>
            <div className="overflow-auto px-4 pb-3">
              <table className="w-full min-w-[40rem] text-left text-[12.5px]">
                <thead className="text-[11px] text-fg-faint"><tr><th className="py-2 pr-3 font-normal">Metode</th><th className="pr-3 text-right font-normal">Sharpe</th><th className="pr-3 text-right font-normal">CAGR</th><th className="pr-3 text-right font-normal">Maks. DD</th><th className="pr-3 text-right font-normal">Rotasi/tahun</th><th className="text-right font-normal">Selisih Sharpe vs 1/N (CI95)</th></tr></thead>
                <tbody>
                  {r.methods.map((m) => (
                    <tr key={m.method} className="border-t border-line">
                      <td className="py-1.5 pr-3 font-medium">{m.label}{m.method === "erc" && <span className="ml-1.5 rounded bg-tick/15 px-1.5 text-[10.5px] text-tick">utama</span>}</td>
                      <td className={`pr-3 text-right font-mono ${tone(m.metrics.sharpe)}`}>{f2(m.metrics.sharpe)}</td>
                      <td className={`pr-3 text-right font-mono ${tone(m.metrics.cagr)}`}>{pc(m.metrics.cagr)}</td>
                      <td className="pr-3 text-right font-mono text-down">{pc(m.metrics.maxDrawdown)}</td>
                      <td className="pr-3 text-right font-mono text-fg-dim">{f2(m.turnoverPerYear, 1)}×</td>
                      <td className="text-right font-mono text-[12px] text-fg-dim">{m.vsEqual ? `${m.vsEqual.diff >= 0 ? "+" : ""}${f2(m.vsEqual.diff)} (${f2(m.vsEqual.ci[0])} … ${f2(m.vsEqual.ci[1])})` : "pembanding"}</td>
                    </tr>
                  ))}
                  {r.volTargeted && (
                    <tr className="border-t border-line"><td className="py-1.5 pr-3 font-medium">ERC + target volatilitas</td><td className={`pr-3 text-right font-mono ${tone(r.volTargeted.metrics.sharpe)}`}>{f2(r.volTargeted.metrics.sharpe)}</td><td className={`pr-3 text-right font-mono ${tone(r.volTargeted.metrics.cagr)}`}>{pc(r.volTargeted.metrics.cagr)}</td><td className="pr-3 text-right font-mono text-down">{pc(r.volTargeted.metrics.maxDrawdown)}</td><td className="pr-3" /><td className="text-right text-[11.5px] text-fg-faint">{r.volTargeted.avgScaleNote}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="px-4 pb-4 text-[11.5px] text-fg-faint">Selisih yang CI95-nya mencakup 0 berarti tidak ada bukti metode itu lebih baik; dalam kasus itu bobot sama sudah cukup. Rasio diversifikasi {f2(r.diversificationRatio)}.</p>
          </Panel>

          <Panel title="Kontribusi tiap strategi" meta="bila dibuang, Sharpe bobot-sama berubah sebesar">
            <ul className="space-y-1 px-4 pb-4 text-[12.5px]">
              {r.dropOne.map((d) => <li key={d.name} className="flex justify-between border-t border-line pt-1.5 first:border-0 first:pt-0"><span>{d.name}</span><span className={`font-mono ${d.dSharpe < 0 ? "text-down" : "text-up"}`}>{d.dSharpe >= 0 ? "+" : ""}{f2(d.dSharpe)}</span></li>)}
              <li className="pt-1 text-[11.5px] text-fg-faint">Negatif = strategi itu membantu portofolio; positif = tanpa strategi itu portofolio justru lebih baik.</li>
            </ul>
          </Panel>
        </>
      )}
    </div>
  );
}
