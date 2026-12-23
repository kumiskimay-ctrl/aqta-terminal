"use client";

import { useEffect, useState } from "react";
import { LwChart } from "@/components/LwChart";
import { Notice, Panel } from "@/components/ui";
import { f2, fin, pc, Stat, tone, day } from "@/components/quant/fmt";
import type { StockLab as Lab } from "@/server/stockQuantLab";

type Resp = Lab & { stale?: boolean; error?: string };
const REGIME: Record<string, string> = { rendah: "text-up", normal: "text-fg", tinggi: "text-warn", ekstrem: "text-down" };

export function useLab(code: string) {
  const [d, setD] = useState<Resp | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    setD(null);
    setErr(null);
    if (!/^[A-Z]{4}$/.test(code)) return;
    let alive = true;
    fetch(`/api/stocks/quant?code=${code}`)
      .then(async (r) => {
        const b = await r.json();
        if (!alive) return;
        if (!r.ok || b.error) setErr(b.error ?? `Permintaan gagal (${r.status})`);
        else setD(b);
      })
      .catch(() => alive && setErr("Tidak bisa menghubungi server."));
    return () => { alive = false; };
  }, [code]);
  return { d, err };
}

/** Lab kuantitatif saham: volatilitas GARCH, rezim, dan backtest terstruktur (mesin yang sama dengan tab crypto). */
export function StockLabPanel({ code }: { code: string }) {
  const { d, err } = useLab(code);
  if (err) return <Panel title="Lab kuantitatif"><Notice error>{err}</Notice></Panel>;
  if (!d) return <Panel title="Lab kuantitatif"><Notice>Menghitung volatilitas dan backtest {code}...</Notice></Panel>;
  const v = d.vol;
  const t0 = d.curves.t;
  const mk = (id: string, color: string, title: string, dashed = false) => ({ kind: "line" as const, color, title, width: 2 as const, dashed, data: t0.map((time, i) => ({ time, value: (d.curves[id] as number[])[i] })) });
  const series = [mk("bh", "#9aa7a1", "Buy & hold", true), mk("sma", "#c792ea", "SMA50/200"), mk("mom", "#4cc9f0", "Momentum 6 bln"), mk("brk", "#f5c451", "Breakout")];
  const rows = [{ id: "bh", name: "Buy & hold", rule: "Pembanding: beli di awal, tahan.", signalNow: null as string | null, full: d.buyHold.full, oos: d.buyHold.oos }, ...d.strategies];
  return (
    <>
      <Panel title={`Volatilitas & rezim · ${d.code}`} meta={`${v.model} · ${d.bars} hari bursa sejak ${day(d.first)}`}>
        <div className="flex flex-col gap-4 p-4">
          <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-gradient-to-br from-raised/70 to-raised/20 p-4">
            <div>
              <p className="text-[12px] text-fg-dim">Rezim volatilitas</p>
              <p className={`text-[28px] font-semibold capitalize leading-tight ${REGIME[v.regime] ?? ""}`}>{v.regime}</p>
            </div>
            <div className="min-w-[14rem] flex-1">
              <p className="text-[13px] leading-relaxed">
                {v.regime === "rendah" ? "Harga bergerak tenang dibanding riwayatnya sendiri." : v.regime === "normal" ? "Pergerakan harga sewajarnya." : v.regime === "tinggi" ? "Harga lebih liar dari biasanya; ukuran posisi sebaiknya diperkecil." : "Pergerakan sangat ekstrem; risiko tinggi."}
                {" "}Lebih bergejolak dari {pc(v.percentile, 0)} hari bursa sebelumnya.
              </p>
              <div className="relative mt-2 h-2 rounded-full bg-gradient-to-r from-up/50 via-warn/50 to-down/60">
                <span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-canvas bg-fg" style={{ left: `${Math.min(98, Math.max(2, (v.percentile ?? 0) * 100))}%` }} />
              </div>
              <div className="mt-1 flex justify-between text-[10.5px] text-fg-faint"><span>Tenang</span><span>Liar</span></div>
            </div>
          </div>

          <div>
            <p className="mb-2 text-[13px] font-semibold">Ramalan gejolak setahun (anualisasi)</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {[["1 hari", pc(v.forecast.d1)], ["5 hari", pc(v.forecast.d5)], ["30 hari", pc(v.forecast.d30)], ["Realisasi 30 hari", pc(v.realized.v30)], ["Realisasi 90 hari", pc(v.realized.v90)]].map(([k, x], i) => (
                <div key={k} className={`rounded-xl px-3 py-2.5 ${i < 3 ? "bg-tick/10" : "bg-raised/50"}`}>
                  <p className="text-[11.5px] text-fg-dim">{k}</p>
                  <p className="mt-0.5 font-mono text-[18px] font-semibold tabular-nums">{x}</p>
                </div>
              ))}
            </div>
            <p className="mt-1.5 text-[11.5px] text-fg-faint">Angka besar berarti harga bisa naik atau turun lebih jauh; bukan arah.</p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl bg-raised/40 p-4 text-[13px]">
              <p className="mb-1.5 font-semibold text-up">Pendekatan yang cocok</p>
              <ul className="space-y-1">{v.recommended.map((x) => <li key={x} className="flex gap-2"><span className="text-up">✓</span>{x}</li>)}</ul>
              {v.avoid.length > 0 && (<><p className="mb-1.5 mt-3 font-semibold text-down">Hindari</p><ul className="space-y-1">{v.avoid.map((x) => <li key={x} className="flex gap-2"><span className="text-down">✕</span>{x}</li>)}</ul></>)}
            </div>
            <div className="rounded-2xl bg-raised/40 p-4">
              <p className="mb-1 text-[13px] font-semibold">Karakter harga</p>
              <p className="text-[13px] text-fg-dim">{v.trend.label === "acak/campuran" ? "Arah harga tidak konsisten, jadi sulit diikuti tren." : `Sifat harga: ${v.trend.label}.`}</p>
              <details className="mt-2">
                <summary className="cursor-pointer text-[12px] text-tick">Angka teknis</summary>
                <div className="mt-1">
                  <Stat k="Ekspansi ATR (5/50)" v={`${f2(v.atrRatio)}×${v.expansion ? " · melebar" : ""}`} cls={v.expansion ? "text-warn" : ""} />
                  <Stat k="Variance ratio 5 hari" v={`${f2(v.trend.vr5)} (z ${f2(v.trend.vr5z)})`} />
                  <Stat k="Efisiensi tren 30 hari" v={f2(v.trend.efficiency)} />
                  {v.garch && <Stat k="Persistensi GARCH" v={v.garch.viable ? `${f2(v.garch.persistence, 3)} · paruh ${f2(v.garch.halfLifeDays, 0)} hari` : "tidak layak, pakai EWMA"} />}
                </div>
              </details>
            </div>
          </div>
          <p className="text-[11.5px] text-fg-faint">Volatilitas ditahunkan dengan 245 hari bursa. Saran strategi adalah daftar aturan, bukan rekomendasi beli/jual.</p>
        </div>
      </Panel>
      <Panel title="Backtest strategi sederhana" meta={`${d.trials} strategi · biaya transaksi dihitung · ekuitas awal = 1`}>
        <div className="p-3"><LwChart series={series} log className="h-[260px]" /></div>
        <div className="grid gap-2 px-3 pb-3 sm:grid-cols-2 lg:grid-cols-4">
          {rows.map((r) => (
            <div key={r.id} className="rounded-2xl bg-raised/40 p-3.5" title={r.rule}>
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-[13px] font-semibold">{r.name}</p>
                {r.signalNow && <span className={`chip ${r.signalNow === "beli" ? "text-up" : ""}`}>{r.signalNow}</span>}
              </div>
              <p className={`mt-1.5 font-mono text-[22px] font-semibold tabular-nums ${tone(r.full.cagr)}`}>{pc(r.full.cagr)}<span className="ml-1 text-[11px] font-normal text-fg-dim">per tahun</span></p>
              <p className="mt-1 text-[11.5px] text-fg-dim">Turun terdalam <span className="font-mono text-down">{fin(r.full.maxDrawdown) ? `-${pc(r.full.maxDrawdown, 0)}` : "–"}</span> · Sharpe <span className="font-mono">{f2(r.full.sharpe)}</span></p>
            </div>
          ))}
        </div>
        <details className="border-t border-line/40">
          <summary className="cursor-pointer px-4 py-2.5 text-[12.5px] text-tick">Tabel lengkap dan uji periode akhir</summary>
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px]">
            <thead className="text-fg-dim"><tr className="text-left">
              <th className="px-4 py-1.5 font-normal">Strategi</th><th className="font-normal">Sinyal kini</th><th className="text-right font-normal">CAGR</th><th className="text-right font-normal">Sharpe</th><th className="text-right font-normal">Maks DD</th><th className="text-right font-normal">Win rate</th><th className="text-right font-normal">Transaksi</th><th className="text-right font-normal">Sharpe sub-periode akhir</th><th className="pr-4 text-right font-normal">CAGR sub-periode akhir</th>
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-line/60" title={r.rule}>
                  <td className="px-4 py-1.5">{r.name}</td>
                  <td className={r.signalNow === "beli" ? "text-up" : "text-fg-dim"}>{r.signalNow ?? "–"}</td>
                  <td className={`text-right font-mono ${tone(r.full.cagr)}`}>{pc(r.full.cagr)}</td>
                  <td className="text-right font-mono">{f2(r.full.sharpe)}</td>
                  <td className="text-right font-mono text-down">{fin(r.full.maxDrawdown) ? `-${pc(r.full.maxDrawdown, 0)}` : "–"}</td>
                  <td className="text-right font-mono">{r.full.winRate == null ? "–" : pc(r.full.winRate, 0)}</td>
                  <td className="text-right font-mono">{r.full.trades || "–"}</td>
                  <td className="text-right font-mono">{f2(r.oos.sharpe)}</td>
                  <td className={`pr-4 text-right font-mono ${tone(r.oos.cagr)}`}>{pc(r.oos.cagr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </details>
        <ul className="space-y-0.5 border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">{d.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      </Panel>
    </>
  );
}
