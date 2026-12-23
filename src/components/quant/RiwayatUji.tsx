"use client";

import { Panel, useApi } from "@/components/ui";
import type { LogView } from "@/lib/quantLog";
import { f2, pc, tone } from "./fmt";

const LEVEL: Record<string, string> = {
  "bukti-kuat": "Bukti kuat",
  "bukti-lemah": "Bukti lemah",
  "tidak-ada-bukti": "Tidak ada bukti",
  "tidak-valid": "Tidak valid",
};

/** Riwayat uji yang pernah dijalankan: bandingkan strategi yang sama lintas hari. Hanya hasil backtest (simulasi), bukan kinerja live. */
export function RiwayatUji({ refreshKey }: { refreshKey: number | undefined }) {
  const { data } = useApi<{ rows: LogView[] }>(`/api/quant/history?k=${refreshKey ?? 0}`, 10 * 60_000);
  const rows = data?.rows ?? [];
  if (rows.length === 0) return null;
  return (
    <Panel title="Riwayat uji" meta="hasil backtest tersimpan, bukan kinerja live">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-[12.5px]">
          <thead>
            <tr className="text-left text-[11.5px] tracking-wide text-fg-dim uppercase">
              <th className="px-4 py-2 font-medium">Tanggal</th>
              <th className="px-3 py-2 font-medium">Strategi</th>
              <th className="px-3 py-2 text-right font-medium">Sharpe uji</th>
              <th className="px-3 py-2 text-right font-medium">vs uji lalu</th>
              <th className="px-3 py-2 text-right font-medium">Maks. drawdown</th>
              <th className="px-3 py-2 text-right font-medium">Transaksi</th>
              <th className="px-4 py-2 font-medium">Kesimpulan</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 20).map((r) => (
              <tr key={`${r.key}-${r.day}`} className="border-t border-line/60">
                <td className="px-4 py-2 font-mono text-fg-dim">{r.day}</td>
                <td className="px-3 py-2">{r.strategy} · {r.coin}{r.strategy === "pairs" && r.coinB ? `/${r.coinB}` : ""} <span className="text-fg-faint">fee {r.feeBps}+{r.slipBps} bps</span></td>
                <td className={`px-3 py-2 text-right font-mono ${tone(r.oos?.sharpe)}`}>{f2(r.oos?.sharpe)}</td>
                <td className={`px-3 py-2 text-right font-mono ${tone(r.dSharpe)}`}>{r.dSharpe == null ? "–" : `${r.dSharpe > 0 ? "+" : ""}${f2(r.dSharpe)}`}</td>
                <td className="px-3 py-2 text-right font-mono text-down">{pc(r.oos?.maxDrawdown)}</td>
                <td className="px-3 py-2 text-right font-mono">{r.oos?.trades ?? "–"}</td>
                <td className="px-4 py-2">{LEVEL[r.verdict] ?? r.verdict}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
