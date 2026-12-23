"use client";

import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { useMemo } from "react";
import { Panel, useApi } from "@/components/ui";
import type { IdxIngest } from "@/server/idxIngest";
import { volumeSignals } from "@/lib/stocks/market";
import { AiButton } from "./AiResult";
import { Gate, SourceBar, rp, sign, toneCls, useIdx } from "./shared";

/** Angka lot ringkas: 1.234 · 12,3 rb · 4,56 jt · 1,2 M. */
function lotFmt(n: number): string {
  const a = Math.abs(n);
  const f = (x: number, d: number) => x.toFixed(d).replace(".", ",");
  if (a >= 1e9) return `${f(a / 1e9, 2)} M`;
  if (a >= 1e6) return `${f(a / 1e6, 2)} jt`;
  if (a >= 1e4) return `${f(a / 1e3, 1)} rb`;
  return Math.round(a).toLocaleString("id-ID");
}

/** Aktivitas volume tak biasa. Ini PROXY dari volume relatif, bukan broker summary dan bukan arus asing. */
export function VolumeView() {
  const { data, error } = useIdx();
  const sm = useApi<{ data: IdxIngest | null }>("/api/stocks/smartmoney", 30 * 60_000).data?.data ?? null;
  const topBroker = useMemo(() => (sm ? [...sm.brokers].sort((a, b) => b.value - a.value).slice(0, 10) : []), [sm]);
  // Bursa melaporkan lembar; 1 lot = 100 lembar
  const lots = (lembar: number) => lembar / 100;
  const foreignAll = useMemo(() => (sm ? sm.foreign.map((f) => ({ ...f, net: lots(f.buy - f.sell), buyL: lots(f.buy), sellL: lots(f.sell) })) : []), [sm]);
  const topForeign = useMemo(() => [...foreignAll].sort((a, b) => Math.abs(b.net) - Math.abs(a.net)).slice(0, 12), [foreignAll]);
  const fTotals = useMemo(() => ({ buyN: foreignAll.filter((f) => f.net > 0).length, sellN: foreignAll.filter((f) => f.net < 0).length, buy: foreignAll.filter((f) => f.net > 0).reduce((a, f) => a + f.net, 0), sell: foreignAll.filter((f) => f.net < 0).reduce((a, f) => a + f.net, 0) }), [foreignAll]);
  const maxNet = Math.max(1, ...topForeign.map((f) => Math.abs(f.net)));
  const maxBroker = Math.max(1, ...topBroker.map((b) => b.value));
  const sig = useMemo(() => (data ? volumeSignals(data.rows).slice(0, 40) : []), [data]);
  return (
    <Gate data={data} error={error}>
      <div className="flex flex-col gap-3">
        <SourceBar data={data} error={error} />
        <AiButton body={{ kind: "volume" }} label="Interpretasi AI" />
        {sm ? (
          <div className="grid gap-3 lg:grid-cols-2">
            <Panel title="Broker teraktif" meta={`10 teratas · data bursa ${sm.date}`}>
              <ol className="divide-y divide-line/60">
                {topBroker.map((b, i) => (
                  <li key={b.id} className="relative flex items-center gap-3 px-4 py-2.5 text-[13px]">
                    <span className="absolute inset-y-1 left-0 rounded-r-md bg-tick/10" style={{ width: `${(b.value / maxBroker) * 100}%` }} aria-hidden />
                    <span className="relative w-5 text-right font-mono text-[11px] text-fg-faint">{i + 1}</span>
                    <span className="relative w-9 font-bold">{b.id}</span>
                    <span className="relative min-w-0 flex-1 truncate text-fg-dim">{b.name}</span>
                    <span className="relative font-mono font-semibold">{rp(b.value)}</span>
                  </li>
                ))}
              </ol>
              <p className="border-t border-line/70 px-4 py-2 text-[12px] text-fg-faint">Ini total transaksi tiap broker, bukan siapa membeli saham tertentu. Broker besar ramai di semua saham, jadi angka ini bukan sinyal akumulasi.</p>
            </Panel>
            <Panel title="Arus asing terbesar" meta={`dalam lot · data bursa ${sm.date}`}>
              <div className="grid grid-cols-2 gap-2 p-3 pb-0">
                <div className="rounded-xl border border-up/30 bg-up/5 px-3 py-2">
                  <p className="flex items-center gap-1 text-[11.5px] text-fg-dim"><ArrowUpRight className="size-3.5 text-up" aria-hidden />Asing beli bersih</p>
                  <p className="font-mono text-[16px] font-semibold text-up">{lotFmt(fTotals.buy)} lot</p>
                  <p className="text-[11px] text-fg-faint">di {fTotals.buyN} saham</p>
                </div>
                <div className="rounded-xl border border-down/30 bg-down/5 px-3 py-2">
                  <p className="flex items-center gap-1 text-[11.5px] text-fg-dim"><ArrowDownRight className="size-3.5 text-down" aria-hidden />Asing jual bersih</p>
                  <p className="font-mono text-[16px] font-semibold text-down">{lotFmt(Math.abs(fTotals.sell))} lot</p>
                  <p className="text-[11px] text-fg-faint">di {fTotals.sellN} saham</p>
                </div>
              </div>
              <div className="px-1 pt-1">
                <div className="grid grid-cols-[3.2rem_1fr_5.5rem] items-center gap-2 px-3 py-1.5 text-[10.5px] text-fg-faint"><span>Saham</span><span className="text-center">← jual bersih · beli bersih →</span><span className="text-right">Net (lot)</span></div>
                <ul>
                  {topForeign.map((f) => {
                    const w = (Math.abs(f.net) / maxNet) * 50;
                    const buy = f.net >= 0;
                    return (
                      <li key={f.code} className="grid grid-cols-[3.2rem_1fr_5.5rem] items-center gap-2 rounded-lg px-3 py-2 text-[13px] hover:bg-raised/40" title={`Beli ${Math.round(f.buyL).toLocaleString("id-ID")} lot · Jual ${Math.round(f.sellL).toLocaleString("id-ID")} lot`}>
                        <span className="font-bold">{f.code}</span>
                        <span className="relative h-2.5 rounded-full bg-raised">
                          <span className="absolute inset-y-0 left-1/2 w-px bg-line-strong" aria-hidden />
                          <span className={`absolute inset-y-0 rounded-full ${buy ? "left-1/2 bg-up" : "right-1/2 bg-down"}`} style={{ width: `${Math.max(1.5, w)}%` }} />
                        </span>
                        <span className={`text-right font-mono font-semibold ${buy ? "text-up" : "text-down"}`}>{buy ? "+" : "−"}{lotFmt(Math.abs(f.net))}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <p className="border-t border-line/70 px-4 py-2 text-[12px] text-fg-faint">1 lot = 100 lembar. Bursa menerbitkan arus asing dalam lembar; di sini sudah dikonversi ke lot. Arahkan kursor ke baris untuk melihat total beli dan jual. Sumber: idx.co.id, diperbarui setelah penutupan.</p>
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
