"use client";

import { useMemo } from "react";
import { Panel } from "@/components/ui";
import { volumeSignals } from "@/lib/stocks/market";
import { AiButton } from "./AiResult";
import { Gate, SourceBar, rp, sign, toneCls, useIdx } from "./shared";

/** Aktivitas volume tak biasa. Ini PROXY dari volume relatif, bukan broker summary dan bukan arus asing. */
export function VolumeView() {
  const { data, error } = useIdx();
  const sig = useMemo(() => (data ? volumeSignals(data.rows).slice(0, 40) : []), [data]);
  return (
    <Gate data={data} error={error}>
      <div className="flex flex-col gap-3">
        <SourceBar data={data} error={error} />
        <AiButton body={{ kind: "volume" }} label="Interpretasi AI" />
        <Panel title="Smart money: data broker belum tersedia" meta="penting">
          <p className="p-4 text-fg-dim">
            Broker summary, net buy/sell asing, dan akumulasi per broker membutuhkan data berlisensi dari BEI atau penyedia data, yang belum tersambung. Halaman ini <b className="text-fg">tidak</b> menampilkan arus broker atau asing.
            Yang ditampilkan di bawah hanyalah proksi: saham dengan volume relatif tinggi dan nilai transaksi besar. Volume tinggi bukan bukti akumulasi atau distribusi oleh pihak tertentu.
          </p>
        </Panel>
        <Panel title="Volume tak biasa" meta={`${sig.length} saham, volume ≥ 2× rata-rata 10 hari, nilai ≥ Rp2M`}>
          {sig.length === 0 ? (
            <p className="px-4 py-4 text-fg-dim">Tidak ada saham yang memenuhi kriteria saat ini.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-[13px]">
                <thead className="text-fg-faint"><tr>{["Kode", "Nama", "Vol relatif", "Nilai", "Hari ini", "Pola"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
                <tbody className="divide-y divide-line/70">
                  {sig.map((s) => (
                    <tr key={s.code}>
                      <td className="px-3 py-2 font-semibold">{s.code}</td>
                      <td className="max-w-[16rem] truncate px-3 py-2 text-fg-dim">{s.name}</td>
                      <td className="px-3 py-2 font-mono">{s.rvol.toFixed(1)}×</td>
                      <td className="px-3 py-2 font-mono text-fg-dim">{rp(s.value)}</td>
                      <td className={`px-3 py-2 font-mono ${toneCls(s.ch)}`}>{sign(s.ch, 2)}</td>
                      <td className="px-3 py-2 text-fg-dim">{s.label}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </Gate>
  );
}
