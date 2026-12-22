"use client";

import { useMemo } from "react";
import { Panel, useApi } from "@/components/ui";
import type { IdxIngest } from "@/server/idxIngest";
import { volumeSignals } from "@/lib/stocks/market";
import { AiButton } from "./AiResult";
import { Gate, SourceBar, rp, sign, toneCls, useIdx } from "./shared";

/** Aktivitas volume tak biasa. Ini PROXY dari volume relatif, bukan broker summary dan bukan arus asing. */
export function VolumeView() {
  const { data, error } = useIdx();
  const sm = useApi<{ data: IdxIngest | null }>("/api/stocks/smartmoney", 30 * 60_000).data?.data ?? null;
  const topBroker = useMemo(() => (sm ? [...sm.brokers].sort((a, b) => b.value - a.value).slice(0, 10) : []), [sm]);
  const topForeign = useMemo(() => (sm ? [...sm.foreign].map((f) => ({ ...f, net: f.buy - f.sell })).sort((a, b) => Math.abs(b.net) - Math.abs(a.net)).slice(0, 12) : []), [sm]);
  const sig = useMemo(() => (data ? volumeSignals(data.rows).slice(0, 40) : []), [data]);
  return (
    <Gate data={data} error={error}>
      <div className="flex flex-col gap-3">
        <SourceBar data={data} error={error} />
        <AiButton body={{ kind: "volume" }} label="Interpretasi AI" />
        {sm ? (
          <div className="grid gap-3 lg:grid-cols-2">
            <Panel title="Broker teraktif (total per anggota bursa)" meta={`data bursa ${sm.date}`}>
              <table className="w-full text-left text-[13px]"><tbody className="divide-y divide-line/70">
                {topBroker.map((b) => <tr key={b.id}><td className="px-3 py-2 font-semibold">{b.id}</td><td className="truncate px-3 py-2 text-fg-dim">{b.name}</td><td className="px-3 py-2 text-right font-mono">{rp(b.value)}</td></tr>)}
              </tbody></table>
              <p className="border-t border-line/70 px-4 py-2 text-[12px] text-fg-faint">Ini total transaksi tiap broker, bukan siapa membeli saham tertentu. Broker besar ramai di semua saham, jadi angka ini bukan sinyal akumulasi.</p>
            </Panel>
            <Panel title="Net asing terbesar (lembar)" meta={`data bursa ${sm.date}`}>
              <table className="w-full text-left text-[13px]"><tbody className="divide-y divide-line/70">
                {topForeign.map((f) => <tr key={f.code}><td className="px-3 py-2 font-semibold">{f.code}</td><td className={`px-3 py-2 text-right font-mono ${f.net >= 0 ? "text-up" : "text-down"}`}>{f.net >= 0 ? "+" : ""}{Math.round(f.net).toLocaleString("id-ID")}</td></tr>)}
              </tbody></table>
              <p className="border-t border-line/70 px-4 py-2 text-[12px] text-fg-faint">Bursa menerbitkan arus asing dalam lembar saham, bukan rupiah. Sumber: idx.co.id, diperbarui setelah penutupan.</p>
            </Panel>
          </div>
        ) : (
          <Panel title="Data broker dan arus asing belum masuk" meta="otomatis">
            <p className="p-4 text-fg-dim">Data ini dikirim otomatis setiap sore oleh kolektor milik admin. Setelah terkirim, tabel broker dan arus asing muncul di sini tanpa langkah apa pun dari pengguna. Yang tampil di bawah hanya proksi dari volume relatif; volume tinggi bukan bukti akumulasi atau distribusi.</p>
          </Panel>
        )}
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
