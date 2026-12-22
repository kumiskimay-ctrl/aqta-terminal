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
        <div className="grid gap-x-8 p-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <Stat k="Rezim volatilitas" v={v.regime} cls={REGIME[v.regime]} />
            <Stat k="Persentil historis" v={pc(v.percentile, 0)} />
            <Stat k="Ekspansi ATR (5/50)" v={`${f2(v.atrRatio)}×${v.expansion ? " · melebar" : ""}`} cls={v.expansion ? "text-warn" : ""} />
            <Stat k="Sifat harga" v={v.trend.label} />
            <Stat k="Variance ratio 5 hari" v={`${f2(v.trend.vr5)} (z ${f2(v.trend.vr5z)})`} />
            <Stat k="Efisiensi tren 30 hari" v={f2(v.trend.efficiency)} />
          </div>
          <div>
            <Stat k="Ramalan vol 1 hari" v={pc(v.forecast.d1)} />
            <Stat k="Ramalan vol 5 hari" v={pc(v.forecast.d5)} />
            <Stat k="Ramalan vol 30 hari" v={pc(v.forecast.d30)} />
            <Stat k="Realisasi 30 / 90 hari" v={`${pc(v.realized.v30)} / ${pc(v.realized.v90)}`} />
            {v.garch && <Stat k="Persistensi GARCH" v={v.garch.viable ? `${f2(v.garch.persistence, 3)} · paruh ${f2(v.garch.halfLifeDays, 0)} hari` : "tidak layak, pakai EWMA"} />}
          </div>
          <div className="text-[12.5px]">
            <p className="text-fg-dim">Pendekatan yang cocok</p>
            <ul className="mb-2 list-disc pl-4">{v.recommended.map((x) => <li key={x}>{x}</li>)}</ul>
            {v.avoid.length > 0 && <><p className="text-fg-dim">Hindari</p><ul className="list-disc pl-4">{v.avoid.map((x) => <li key={x}>{x}</li>)}</ul></>}
            <p className="mt-2 text-[11.5px] text-fg-faint">Volatilitas ditahunkan dengan 245 hari bursa. Saran strategi adalah daftar aturan, bukan rekomendasi beli/jual.</p>
          </div>
        </div>
      </Panel>
      <Panel title="Backtest strategi sederhana" meta={`${d.trials} strategi · biaya transaksi dihitung · ekuitas awal = 1`}>
        <div className="p-3"><LwChart series={series} log className="h-[260px]" /></div>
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
        <ul className="space-y-0.5 border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">{d.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      </Panel>
    </>
  );
}
