"use client";

import { MiniSpark, Notice, Panel, useApi } from "@/components/ui";

interface SidResp { code: string; series: { month: string; sid: number; prev: number | null; ffPct: number | null }[] }

const nf = (n: number) => n.toLocaleString("id-ID");
const monthLabel = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString("id-ID", { month: "short", year: "numeric" });

/** Jumlah SID (investor unik) pemegang saham ini, dari laporan bulanan emiten ke BEI. */
export function SidCard({ code }: { code: string }) {
  const { data, error } = useApi<SidResp>(code ? `/api/stocks/sid?code=${code}` : null, 6 * 3600_000);
  const s = data?.series ?? [];
  const last = s[s.length - 1];
  const prev = last ? (last.prev ?? s[s.length - 2]?.sid ?? null) : null;
  const diff = last && prev != null ? last.sid - prev : null;
  const pct = diff != null && prev ? (diff / prev) * 100 : null;
  const tone = diff == null || diff === 0 ? "text-fg-dim" : diff > 0 ? "text-up" : "text-down";

  return (
    <Panel title={`Jumlah SID ${code}`} meta={last ? `laporan ${monthLabel(last.month)} · BEI` : "laporan bulanan emiten ke BEI"}>
      {error && <Notice error>{error}</Notice>}
      {data && !last && <Notice>Belum ada data SID untuk {code}. Laporan bulanan emiten dikumpulkan dari Keterbukaan Informasi IDX; sebagian emiten belum atau tidak melaporkannya.</Notice>}
      {last && (
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11.5px] uppercase tracking-wide text-fg-dim">Investor unik (SID)</p>
              <p className="font-mono text-[26px] font-semibold leading-tight tabular-nums">{nf(last.sid)}</p>
              {diff != null && (
                <p className={`mt-0.5 font-mono text-[12.5px] tabular-nums ${tone}`}>
                  {diff > 0 ? "▲ +" : diff < 0 ? "▼ −" : ""}{nf(Math.abs(diff))}{pct != null ? ` (${diff >= 0 ? "+" : "−"}${Math.abs(pct).toFixed(2)}%)` : ""} <span className="text-fg-faint">vs bulan lalu</span>
                </p>
              )}
            </div>
            {s.length >= 2 && <MiniSpark values={s.map((x) => x.sid)} width={180} height={44} />}
            {last.ffPct != null && (
              <div>
                <p className="text-[11.5px] uppercase tracking-wide text-fg-dim">Free float</p>
                <p className="font-mono text-[20px] font-semibold tabular-nums">{last.ffPct.toFixed(2)}%</p>
              </div>
            )}
          </div>
          {s.length > 1 && (
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead className="text-fg-dim"><tr className="text-left"><th className="py-1 font-normal">Bulan</th><th className="py-1 text-right font-normal">SID</th><th className="py-1 text-right font-normal">Perubahan</th></tr></thead>
                <tbody>
                  {s.slice().reverse().slice(0, 6).map((x, i, arr) => {
                    const before = x.prev ?? arr[i + 1]?.sid ?? null;
                    const d = before != null ? x.sid - before : null;
                    return (
                      <tr key={x.month} className="border-t border-line/60">
                        <td className="py-1.5">{monthLabel(x.month)}</td>
                        <td className="py-1.5 text-right font-mono tabular-nums">{nf(x.sid)}</td>
                        <td className={`py-1.5 text-right font-mono tabular-nums ${d == null || d === 0 ? "text-fg-faint" : d > 0 ? "text-up" : "text-down"}`}>{d == null ? "–" : `${d > 0 ? "+" : d < 0 ? "−" : ""}${nf(Math.abs(d))}`}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-[11px] text-fg-faint">SID = Single Investor ID: satu investor dihitung sekali walau memegang lewat beberapa rekening. Sumber: Laporan Bulanan Registrasi Pemegang Efek (dilaporkan emiten).</p>
        </div>
      )}
    </Panel>
  );
}
