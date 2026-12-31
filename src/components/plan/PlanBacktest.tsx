"use client";

import type { BacktestData } from "@/app/api/plan/backtest/route";
import type { SetStats } from "@/lib/plan/backtest";
import { Notice, Panel, SkeletonRows, useApi } from "@/components/ui";

const pc = (v: number | null, d = 1) => (v == null ? "–" : `${v >= 0 ? "+" : ""}${v.toFixed(d)}%`);
const TONE = { terbukti: "border-up/40 bg-up/10 text-up", "belum-terbukti": "border-warn/40 bg-warn/10 text-warn", "data-kurang": "border-line bg-raised text-fg-dim" } as const;
const LABEL = { terbukti: "Ada indikasi keunggulan", "belum-terbukti": "Belum terbukti", "data-kurang": "Data belum cukup" } as const;

function Row({ name, s }: { name: string; s: SetStats }) {
  return (
    <tr className="border-t border-line/50">
      <td className="py-2 pr-3 font-medium">{name}</td>
      <td className="py-2 pr-3 text-right font-mono">{s.n}</td>
      <td className="py-2 pr-3 text-right font-mono">{s.hitPct == null ? "–" : `${s.hitPct.toFixed(0)}%`}</td>
      <td className={`py-2 pr-3 text-right font-mono ${(s.avgPct ?? 0) >= 0 ? "text-up" : "text-down"}`}>{pc(s.avgPct, 2)}</td>
      <td className="py-2 pr-3 text-right font-mono">{pc(s.baselinePct, 2)}</td>
      <td className={`py-2 pr-3 text-right font-mono ${(s.edgePct ?? 0) >= 0 ? "text-up" : "text-down"}`}>{pc(s.edgePct, 2)}</td>
      <td className="py-2 pr-3 text-right font-mono text-fg-dim">{s.sePct == null ? "–" : `±${s.sePct.toFixed(2)}`}</td>
      <td className="py-2 text-right font-mono">{s.profitFactor == null ? "–" : s.profitFactor.toFixed(2)}</td>
    </tr>
  );
}

/** Bukti historis untuk komponen grafik mesin sinyal. Diberi label jujur: hanya faktor grafik, data uji dipisah, biaya dihitung. */
export function PlanBacktest({ market }: { market: "stock" | "crypto" }) {
  const { data, error, loading } = useApi<BacktestData>(`/api/plan/backtest?m=${market}`, 6 * 3600_000);
  return (
    <Panel title="Uji historis sinyal beli dari grafik" meta="data lalu, bukan jaminan">
      <div className="space-y-3 p-4">
        {loading && !data && <SkeletonRows rows={4} />}
        {error && !data && <Notice>{error}</Notice>}
        {data && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full border px-2.5 py-0.5 text-[12px] font-semibold ${TONE[data.verdict]}`}>{LABEL[data.verdict]}</span>
              <p className="text-[12.5px] leading-relaxed">{data.headline}</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-[12px]">
                <thead className="text-fg-faint">
                  <tr className="text-right"><th className="pb-1.5 pr-3 text-left font-normal">Periode</th><th className="pb-1.5 pr-3 font-normal">Transaksi</th><th className="pb-1.5 pr-3 font-normal">Menang</th><th className="pb-1.5 pr-3 font-normal">Rata-rata</th><th className="pb-1.5 pr-3 font-normal">Tanpa sinyal</th><th className="pb-1.5 pr-3 font-normal">Selisih</th><th className="pb-1.5 pr-3 font-normal">Ketidakpastian</th><th className="pb-1.5 font-normal">Profit factor</th></tr>
                </thead>
                <tbody>
                  <Row name="Data latih (60% awal)" s={data.train} />
                  <Row name="Data uji terpisah (40% akhir)" s={data.test} />
                </tbody>
              </table>
            </div>
            <p className="text-[11.5px] leading-relaxed text-fg-faint">
              Diuji pada {data.universe.length} {market === "crypto" ? "koin" : "saham"} besar ({data.universe.join(", ")}), sekitar {data.bars} hari tiap aset. Hanya komponen grafik yang diuji, karena fundamental, arus dana, dan derivatif tidak punya riwayat harian. Setiap rencana dihitung hanya dari data sampai hari itu, masuk di harga buka hari berikutnya, stop dianggap kena lebih dulu bila bersamaan dengan target, ditahan maksimal 20 hari, dan biaya 0,5% per transaksi sudah dikurangkan. "Tanpa sinyal" adalah rata-rata masuk di hari mana pun dengan aturan keluar waktu yang sama.
            </p>
            <p className="text-[11.5px] leading-relaxed text-fg-faint">Kolom ± adalah ketidakpastian hasil rata-rata. Transaksi di pekan yang sama dihitung sebagai satu kelompok karena saham sering bergerak bersamaan. Label "terbukti" butuh selisih lebih dari 1,96 kali ketidakpastian itu.</p>
          </>
        )}
      </div>
    </Panel>
  );
}
